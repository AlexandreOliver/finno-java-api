-- Usuários do sistema.
CREATE TABLE users
(
    id         UUID         NOT NULL,
    name       VARCHAR(100) NOT NULL,
    email      VARCHAR(120) NOT NULL,
    -- Hash BCrypt da senha.
    password   VARCHAR(72)  NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT users_pk PRIMARY KEY (id),
    CONSTRAINT unique_email UNIQUE (email)
);

COMMENT ON TABLE users IS 'usuarios do sistema';
