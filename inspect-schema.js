const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const db = new sqlite3.Database(
  path.join(__dirname, 'nexavest.db'),
  sqlite3.OPEN_READONLY
);
db.all(
  "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  [],
  (err, tables) => {
    if (err) {
      console.error(err.message);
      return db.close();
    }
    let index = 0;
    function next() {
      if (index >= tables.length) {
        console.log('\nSchema inspection completed.');
        return db.close();
      }
      const table = tables[index++];
      console.log('\n================================');
      console.log('TABLE: ' + table.name);
      console.log('================================');
      db.all('PRAGMA table_info("' + table.name + '")', [], (columnErr, columns) => {
        if (columnErr) {
          console.log(columnErr.message);
          return next();
        }
        columns.forEach(c => {
          console.log(
            c.name + ' | ' + c.type +
            ' | NOT NULL: ' + c.notnull +
            ' | PRIMARY KEY: ' + c.pk
          );
        });
        db.all('PRAGMA foreign_key_list("' + table.name + '")', [], (fkErr, keys) => {
          if (!fkErr && keys.length) {
            console.log('FOREIGN KEYS:');
            keys.forEach(k => {
              console.log(
                k.from + ' -> ' + k.table + '.' + k.to
              );
            });
          }
          next();
        });
      });
    }
    next();
  }
);
