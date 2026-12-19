export async function initializeLegacyUsersTable(pool) {
  await pool.query(`
    CREATE TABLE users (
      phone VARCHAR(190) PRIMARY KEY,
      email VARCHAR(320) NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(255) NOT NULL,
      credits INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  // The legacy bootstrap supplies this foreign key target before migration 59.
  await pool.query("CREATE TABLE IF NOT EXISTS pets (id INT PRIMARY KEY) ENGINE=InnoDB");
}
