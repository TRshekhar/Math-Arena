-- ============================================================
-- Seed 02: questions  (15 default math questions for teacher@brainblitz.dev)
-- Requires: seed_01_users.sql
-- Safe to re-run: a question with the same text for the same user is skipped.
-- ideal_time_seconds is filled automatically (estimated from type + difficulty).
-- The quota counter on users is updated automatically by the trigger.
-- ============================================================

INSERT INTO questions (
    user_id, question_text, question_type, difficulty, category,
    option_a, option_b, option_c, option_d, correct_answer, default_time_seconds
)
SELECT u.user_id, v.question_text, v.question_type, v.difficulty, v.category,
       v.option_a, v.option_b, v.option_c, v.option_d, v.correct_answer, v.default_time_seconds
  FROM users u
 CROSS JOIN (VALUES
    -- Arithmetic
    ('What is 12 x 12?', 'mcq', 'easy', 'Arithmetic',
        '124', '144', '132', '148', 'B', 20),
    ('What is 15% of 200?', 'mcq', 'easy', 'Arithmetic',
        '20', '25', '30', '35', 'C', 20),
    ('Evaluate: 7 + 3 x (8 - 2)^2 / 4', 'subjective', 'medium', 'Arithmetic',
        NULL, NULL, NULL, NULL, '34', 45),

    -- Algebra
    ('Solve for x: 2x + 6 = 18', 'mcq', 'easy', 'Algebra',
        '4', '6', '8', '12', 'B', 20),
    ('What is the larger root of x^2 - 5x + 6 = 0?', 'subjective', 'medium', 'Algebra',
        NULL, NULL, NULL, NULL, '3', 40),

    -- Geometry
    ('What is the area of a circle with radius 7? (use pi = 22/7)', 'mcq', 'easy', 'Geometry',
        '144', '154', '44', '49', 'B', 25),
    ('What is the hypotenuse of a right triangle with legs 6 and 8?', 'mcq', 'medium', 'Geometry',
        '9', '10', '12', '14', 'B', 30),
    ('What is the sum of the interior angles of a hexagon (in degrees)?', 'subjective', 'easy', 'Geometry',
        NULL, NULL, NULL, NULL, '720', 30),

    -- Calculus
    ('What is the derivative of x^3?', 'mcq', 'medium', 'Calculus',
        'x^2', '3x^2', '3x', 'x^3/3', 'B', 30),
    ('Evaluate the integral of 3x^2 dx from 0 to 2', 'subjective', 'hard', 'Calculus',
        NULL, NULL, NULL, NULL, '8', 90),

    -- Logarithms
    ('What is log2(32)?', 'mcq', 'medium', 'Logarithms',
        '4', '5', '6', '16', 'B', 25),

    -- Trigonometry
    ('What is sin(30 degrees)?', 'mcq', 'easy', 'Trigonometry',
        '1/2', 'sqrt(3)/2', '1', '0', 'A', 20),

    -- Number Theory
    ('What is the LCM of 12 and 18?', 'mcq', 'medium', 'Number Theory',
        '6', '36', '72', '216', 'B', 30),

    -- Combinatorics
    ('In how many ways can the letters of the word MATH be arranged?', 'subjective', 'medium', 'Combinatorics',
        NULL, NULL, NULL, NULL, '24', 45),

    -- Statistics
    ('What is the mean of 4, 8, 12, 16 and 20?', 'subjective', 'easy', 'Statistics',
        NULL, NULL, NULL, NULL, '12', 30)
 ) AS v(question_text, question_type, difficulty, category,
        option_a, option_b, option_c, option_d, correct_answer, default_time_seconds)
 WHERE u.email = 'teacher@brainblitz.dev'
   AND NOT EXISTS (
        SELECT 1 FROM questions q
         WHERE q.user_id = u.user_id AND q.question_text = v.question_text
   );
