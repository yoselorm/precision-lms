// The API's role values stay as they are ("trainer"); this is only what
// people see. Trainers are called instructors throughout the app.
const ROLE_LABELS = { trainer: "instructor" };

export const roleLabel = (role) => ROLE_LABELS[role] ?? role ?? "";

// "a learner", "an instructor", "an admin"
export const withArticle = (word) => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
