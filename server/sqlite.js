import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const migration = new URL('../drizzle/0000_cuddly_viper.sql', import.meta.url);

// Let the local game and tests run the same queries as the hosted D1 table.
export function openTableDatabase(filename = ':memory:') {
  const conn = new DatabaseSync(filename);
  if (!conn.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='blackjack_tables'").get()) {
    conn.exec(readFileSync(migration, 'utf8'));
  }
  return {
    conn,
    prepare(query) {
      const statement = conn.prepare(query);
      return {
        bind(...args) {
          return {
            async first() { return statement.get(...args); },
            async run() { return { meta: statement.run(...args) }; }
          };
        }
      };
    }
  };
}
