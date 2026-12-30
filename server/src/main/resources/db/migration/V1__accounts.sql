-- Never change this file once it has run anywhere that matters.  Add a V2__something.sql instead.
--
-- The collation compares text exactly.  MySQL's usual one ignores accents and case, which would
-- let one email address sign in to another's account.

create table account (
    id bigint not null auto_increment,
    created_at datetime(6) not null,
    email varchar(254) not null,
    address varchar(20) not null,
    is_paid bit(1) not null,
    last_sign_in_at datetime(6) not null,
    primary key (id),
    unique key account_email (email),
    unique key account_address (address)
) character set utf8mb4 collate utf8mb4_0900_bin;

create table sign_in_code (
    id bigint not null auto_increment,
    created_at datetime(6) not null,
    expires_at datetime(6) not null,
    email varchar(254) not null,
    code_hash varchar(64) not null,
    client_ip varchar(45) not null,
    attempt_count int not null,
    used_at datetime(6),
    primary key (id),
    key sign_in_code_email (email, created_at),
    key sign_in_code_client_ip (client_ip, created_at)
) character set utf8mb4 collate utf8mb4_0900_bin;

create table web_session (
    id bigint not null auto_increment,
    account_id bigint not null,
    token_hash varchar(64) not null,
    created_at datetime(6) not null,
    expires_at datetime(6) not null,
    primary key (id),
    unique key web_session_token_hash (token_hash),
    constraint web_session_account foreign key (account_id) references account (id)
) character set utf8mb4 collate utf8mb4_0900_bin;

create table setup_code (
    id bigint not null auto_increment,
    account_id bigint not null,
    code_hash varchar(64) not null,
    created_at datetime(6) not null,
    expires_at datetime(6) not null,
    used_at datetime(6),
    primary key (id),
    unique key setup_code_code_hash (code_hash),
    constraint setup_code_account foreign key (account_id) references account (id)
) character set utf8mb4 collate utf8mb4_0900_bin;

create table computer (
    id bigint not null auto_increment,
    account_id bigint not null,
    name varchar(60) not null,
    token_hash varchar(64) not null,
    created_at datetime(6) not null,
    last_used_at datetime(6),
    primary key (id),
    unique key computer_token_hash (token_hash),
    constraint computer_account foreign key (account_id) references account (id)
) character set utf8mb4 collate utf8mb4_0900_bin;
