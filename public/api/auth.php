<?php
// GET: estado de la sesión y token CSRF. POST ?action=setup|login|logout|password.

require __DIR__ . '/lib/auth.php';

// Debe coincidir con config.example.php: esa llave es pública.
const EXAMPLE_SETUP_KEY = 'CAMBIA-ESTA-LLAVE';

function state(bool $authenticated, int $status = 200): never
{
    json_out([
        'authenticated' => $authenticated,
        'needs_setup' => !has_admin(),
        'csrf' => csrf_token(),
    ], $status);
}

function has_admin(): bool
{
    return db()->query('SELECT COUNT(*) FROM admins')->fetchColumn() > 0;
}

function field(string $name): string
{
    $value = body()[$name] ?? null;
    return is_string($value) ? $value : '';
}

/** 422 si no cumple; bcrypt ignora lo que pase de 72 bytes. */
function new_password(): string
{
    $password = field('password');
    if (mb_strlen($password) < 10 || strlen($password) > 72) {
        fail('La contraseña debe tener entre 10 y 72 caracteres.', 422);
    }
    return $password;
}

function setup(): never
{
    require_csrf();
    if (has_admin()) {
        fail('La instalación ya se completó.', 403);
    }
    count_attempt();
    $key = config()['setup_key'] ?? '';
    if (
        !is_string($key) || $key === '' || $key === EXAMPLE_SETUP_KEY
        || !hash_equals($key, field('setup_key'))
    ) {
        fail('Llave de instalación no válida. Revisa setup_key en config.php.', 403);
    }
    clear_attempts();

    $usuario = trim(field('usuario'));
    if (mb_strlen($usuario) < 3 || mb_strlen($usuario) > 60) {
        fail('El usuario debe tener entre 3 y 60 caracteres.', 422);
    }
    $hash = password_hash(new_password(), PASSWORD_DEFAULT);
    // Condicional: dos instalaciones simultáneas no crean dos administradores.
    $insert = db()->prepare(
        'INSERT INTO admins (usuario, password_hash) SELECT ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM admins)'
    );
    $insert->execute([$usuario, $hash]);
    if ($insert->rowCount() !== 1) {
        fail('La instalación ya se completó.', 403);
    }
    start_admin_session((int) db()->lastInsertId(), $hash);
    state(true, 201);
}

function login(): never
{
    require_csrf();
    count_attempt();
    $password = field('password');
    $query = db()->prepare('SELECT id, password_hash FROM admins WHERE usuario = ?');
    $query->execute([trim(field('usuario'))]);
    $admin = $query->fetch();

    if (!$admin) {
        password_hash($password, PASSWORD_DEFAULT); // Mismo tiempo que con un usuario real.
    }
    if (!$admin || strlen($password) > 72 || !password_verify($password, $admin['password_hash'])) {
        fail('Usuario o contraseña incorrectos.', 401);
    }
    clear_attempts();
    start_admin_session($admin['id'], $admin['password_hash']);
    state(true);
}

function change_password(): never
{
    require_admin();
    count_attempt();
    $query = db()->prepare('SELECT password_hash FROM admins WHERE id = ?');
    $query->execute([$_SESSION['admin_id']]);
    // 422 y no 401: el panel interpreta 401 como sesión caducada.
    if (!password_verify(field('current'), (string) $query->fetchColumn())) {
        fail('La contraseña actual no es correcta.', 422);
    }
    clear_attempts();

    $hash = password_hash(new_password(), PASSWORD_DEFAULT);
    db()->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')->execute([$hash, $_SESSION['admin_id']]);
    start_admin_session($_SESSION['admin_id'], $hash);
    state(true);
}

function logout(): never
{
    require_admin();
    end_admin_session();
    state(false);
}

$action = $_GET['action'] ?? '';
$handler = match ($action) {
    '' => null,
    'setup' => setup(...),
    'login' => login(...),
    'logout' => logout(...),
    'password' => change_password(...),
    default => fail('Acción no encontrada.', 404),
};

if ($_SERVER['REQUEST_METHOD'] !== ($handler ? 'POST' : 'GET')) {
    header('Allow: ' . ($handler ? 'POST' : 'GET'));
    fail('Método no permitido.', 405);
}

$handler ? $handler() : state(is_admin());
