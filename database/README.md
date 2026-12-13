# Database Tables

Automatically generated from SQL files.

## users

### Entity Description

The $tableName entity represents users records in the database.

| Column | Data type | Description |
|---|---|---|
| user_id | BIGINT | Unique identifier for the users entity. |
| email | TEXT | Stores email information. |
| password | TEXT | Stores password information. |
| name | TEXT | Name associated with the users record. |
| question_quota | INTEGER | Stores question quota information. |
| question_count | INTEGER | Stores question count information. |
| created_at | TIMESTAMPTZ | Timestamp indicating when the record was created. |

_Source: schema.sql_

## questions

### Entity Description

The $tableName entity represents questions records in the database.

| Column | Data type | Description |
|---|---|---|
| question_id | BIGINT | Unique identifier for the questions entity. |
| user_id | BIGINT | Unique identifier for the questions entity. |
| question_text | TEXT | Stores question text information. |
| question_type | TEXT | Stores question type information. |
| difficulty | TEXT | Stores difficulty information. |
| category | TEXT | Stores category information. |
| option_a | TEXT | Stores option a information. |
| option_b | TEXT | Stores option b information. |
| option_c | TEXT | Stores option c information. |
| option_d | TEXT | Stores option d information. |
| correct_answer | TEXT | Stores correct answer information. |
| default_time_seconds | INTEGER | Stores default time seconds information. |
| ideal_time_seconds | INTEGER | Stores ideal time seconds information. |
| ideal_time_source | TEXT | Stores ideal time source information. |
| created_at | TIMESTAMPTZ | Timestamp indicating when the record was created. |
| deleted_at | TIMESTAMPTZ | Stores deleted at information. |
| AND | option_c | Stores and information. |
| AND | correct_answer | Stores and information. |

_Source: schema.sql_

## history

### Entity Description

The $tableName entity represents history records in the database.

| Column | Data type | Description |
|---|---|---|
| contest_id | BIGINT | Unique identifier for the history entity. |
| user_id | BIGINT | Unique identifier for the history entity. |
| contest_type | TEXT | Stores contest type information. |
| num_participants | SMALLINT | Stores num participants information. |
| status | TEXT | Stores status information. |
| started_at | TIMESTAMPTZ | Stores started at information. |
| ended_at | TIMESTAMPTZ | Stores ended at information. |
| winner | TEXT | Stores winner information. |

_Source: schema.sql_

## history_questions

### Entity Description

The $tableName entity represents history_questions records in the database.

| Column | Data type | Description |
|---|---|---|
| contest_id | BIGINT | Unique identifier for the history_questions entity. |
| question_id | BIGINT | Unique identifier for the history_questions entity. |
| position | SMALLINT | Stores position information. |
| default_time_seconds | INTEGER | Stores default time seconds information. |
| ideal_time_seconds | INTEGER | Stores ideal time seconds information. |
| extended_seconds | INTEGER | Stores extended seconds information. |
| extension_count | SMALLINT | Stores extension count information. |
| last_extended_at | TIMESTAMPTZ | Stores last extended at information. |
| time_limit_seconds | INTEGER | Stores time limit seconds information. |

_Source: schema.sql_

## history_participants

### Entity Description

The $tableName entity represents history_participants records in the database.

| Column | Data type | Description |
|---|---|---|
| participant_id | BIGINT | Unique identifier for the history_participants entity. |
| contest_id | BIGINT | Unique identifier for the history_participants entity. |
| display_name | TEXT | Name associated with the history_participants record. |
| team | SMALLINT | Stores team information. |
| score | INTEGER | Stores score information. |

_Source: schema.sql_

## history_answers

### Entity Description

The $tableName entity represents history_answers records in the database.

| Column | Data type | Description |
|---|---|---|
| answer_id | BIGINT | Unique identifier for the history_answers entity. |
| contest_month | DATE | Stores contest month information. |
| contest_id | BIGINT | Unique identifier for the history_answers entity. |
| participant_id | BIGINT | Unique identifier for the history_answers entity. |
| question_id | BIGINT | Unique identifier for the history_answers entity. |
| displayed_at | TIMESTAMPTZ | Stores displayed at information. |
| answered_at | TIMESTAMPTZ | Stores answered at information. |
| selected_answer | TEXT | Stores selected answer information. |
| is_correct | BOOLEAN | Stores is correct information. |
| response_time_ms | INTEGER | Stores response time ms information. |
| speed_ratio | NUMERIC(6,2) | Stores speed ratio information. |
| speed_tag | TEXT | Stores speed tag information. |
| REFERENCES | history_questions (contest_id, question_id) | Stores references information. |
| REFERENCES | history_participants (contest_id, participant_id) | Stores references information. |

_Source: schema.sql_

## password_resets

### Entity Description

The $tableName entity represents password_resets records in the database.

| Column | Data type | Description |
|---|---|---|
| reset_id | BIGINT | Unique identifier for the password_resets entity. |
| user_id | BIGINT | Unique identifier for the password_resets entity. |
| token_hash | TEXT | Stores token hash information. |
| expires_at | TIMESTAMPTZ | Stores expires at information. |
| used_at | TIMESTAMPTZ | Stores used at information. |
| created_at | TIMESTAMPTZ | Timestamp indicating when the record was created. |

_Source: migrations\002_additions.sql_
