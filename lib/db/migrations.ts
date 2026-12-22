/**
 * Applied in order, once each, at start. Never edit one that has reached
 * `main`: add another. Running containers overlap during a deploy, so a change
 * must keep the previous version of the code working.
 */
export const MIGRATIONS: readonly { id: string; sql: string }[] = [
  {
    id: "001-admin-login-attempts",
    sql: `
      CREATE TABLE admin_login_attempts (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        ip text NOT NULL,
        at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX admin_login_attempts_at ON admin_login_attempts (at);
    `,
  },
];
