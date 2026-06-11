import sqlite3
import os

def export_sqlite_to_mysql_dump():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    db_path = os.path.join(base_dir, 'backend', 'trafficvision.db')
    dump_path = os.path.join(base_dir, 'backend', 'trafficvision_dump.sql')
    
    if not os.path.exists(db_path):
        print(f"Error: SQLite database not found at {db_path}")
        return
        
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    sql_dump = []
    sql_dump.append("-- MySQL Dump for TraffiVision Command Center")
    sql_dump.append("-- Database Name: internship")
    sql_dump.append("-- Generated from SQLite trafficvision.db")
    sql_dump.append("\nCREATE DATABASE IF NOT EXISTS `internship`;")
    sql_dump.append("USE `internship`;\n")
    
    # List of tables to drop/create
    tables_order = ['virtual_rules', 'violations', 'accidents', 'registrations', 'cameras', 'users']
    for t in tables_order:
        sql_dump.append(f"DROP TABLE IF EXISTS `{t}`;")
    sql_dump.append("")
    
    # Table Schemas
    sql_dump.append("""
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(100) UNIQUE NOT NULL,
  `hashed_password` VARCHAR(255) NOT NULL,
  `role` VARCHAR(50) DEFAULT 'operator',
  `is_active` BOOLEAN DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    sql_dump.append("""
CREATE TABLE `cameras` (
  `id` INT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `junction` VARCHAR(150) NOT NULL,
  `stream_url` VARCHAR(255) NOT NULL,
  `status` VARCHAR(50) DEFAULT 'ACTIVE',
  `fps` FLOAT DEFAULT 30.0,
  `resolution` VARCHAR(50) DEFAULT '1920x1080'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    sql_dump.append("""
CREATE TABLE `violations` (
  `id` VARCHAR(50) PRIMARY KEY,
  `timestamp` VARCHAR(50) NOT NULL,
  `plate` VARCHAR(50) NOT NULL,
  `type` VARCHAR(50) NOT NULL,
  `value` VARCHAR(50) NOT NULL,
  `fine` INT NOT NULL,
  `status` VARCHAR(50) DEFAULT 'PENDING',
  `image_url` VARCHAR(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    sql_dump.append("""
CREATE TABLE `accidents` (
  `id` VARCHAR(50) PRIMARY KEY,
  `junction` VARCHAR(150) NOT NULL,
  `timestamp` VARCHAR(50) NOT NULL,
  `severity` INT NOT NULL,
  `vehicles` VARCHAR(150) NOT NULL,
  `status` VARCHAR(50) DEFAULT 'PENDING OPERATOR',
  `image_url` VARCHAR(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    sql_dump.append("""
CREATE TABLE `registrations` (
  `id` VARCHAR(50) PRIMARY KEY,
  `plate` VARCHAR(50) UNIQUE NOT NULL,
  `owner` VARCHAR(100) NOT NULL,
  `father_name` VARCHAR(100) NOT NULL,
  `address` VARCHAR(255) NOT NULL,
  `brand` VARCHAR(100) NOT NULL,
  `model` VARCHAR(100) NOT NULL,
  `vehicle_class` VARCHAR(100) NOT NULL,
  `fuel_type` VARCHAR(50) NOT NULL,
  `registration_date` VARCHAR(50) NOT NULL,
  `insurance_expiry` VARCHAR(50) NOT NULL,
  `pollution_status` VARCHAR(50) DEFAULT 'ACTIVE',
  `tax_status` VARCHAR(50) DEFAULT 'PAID'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    sql_dump.append("""
CREATE TABLE `virtual_rules` (
  `id` VARCHAR(50) PRIMARY KEY,
  `type` VARCHAR(50) NOT NULL,
  `limit` INT DEFAULT 0,
  `camera_id` INT,
  `p1_x` INT NOT NULL,
  `p1_y` INT NOT NULL,
  `p2_x` INT NOT NULL,
  `p2_y` INT NOT NULL,
  FOREIGN KEY (`camera_id`) REFERENCES `cameras` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
""")

    def escape_str(val):
        if val is None:
            return "NULL"
        if isinstance(val, bool):
            return "1" if val else "0"
        if isinstance(val, (int, float)):
            return str(val)
        # Escape single quotes for MySQL
        escaped = str(val).replace("'", "''")
        return f"'{escaped}'"

    # Helper to export table data
    def export_table(table_name, columns, sqlite_columns_str=None):
        sql_dump.append(f"\n-- Data for table `{table_name}`")
        sel_cols = sqlite_columns_str if sqlite_columns_str else ", ".join([f"`{c}`" for c in columns])
        cursor.execute(f"SELECT {sel_cols} FROM {table_name}")
        rows = cursor.fetchall()
        
        if not rows:
            sql_dump.append(f"-- No data in table `{table_name}`")
            return
            
        sql_dump.append(f"INSERT INTO `{table_name}` ({', '.join([f'`{c}`' for c in columns])}) VALUES")
        values_list = []
        for row in rows:
            escaped_vals = [escape_str(val) for val in row]
            values_list.append(f"  ({', '.join(escaped_vals)})")
            
        sql_dump.append(",\n".join(values_list) + ";")

    # Export all tables in referential integrity order (cameras/users/registrations first)
    export_table('users', ['id', 'username', 'hashed_password', 'role', 'is_active'])
    export_table('cameras', ['id', 'name', 'junction', 'stream_url', 'status', 'fps', 'resolution'])
    export_table('violations', ['id', 'timestamp', 'plate', 'type', 'value', 'fine', 'status', 'image_url'])
    export_table('accidents', ['id', 'junction', 'timestamp', 'severity', 'vehicles', 'status', 'image_url'])
    export_table('registrations', ['id', 'plate', 'owner', 'father_name', 'address', 'brand', 'model', 'vehicle_class', 'fuel_type', 'registration_date', 'insurance_expiry', 'pollution_status', 'tax_status'])
    
    # SQLite table has 'limit' column, but we must escape it for query
    export_table('virtual_rules', ['id', 'type', 'limit', 'camera_id', 'p1_x', 'p1_y', 'p2_x', 'p2_y'], sqlite_columns_str="`id`, `type`, `limit`, `camera_id`, `p1_x`, `p1_y`, `p2_x`, `p2_y`")

    # Write out the dump file
    with open(dump_path, 'w', encoding='utf-8') as f:
        f.write("\n".join(sql_dump))
        
    print(f"Successfully generated MySQL script: {dump_path}")

if __name__ == '__main__':
    export_sqlite_to_mysql_dump()
