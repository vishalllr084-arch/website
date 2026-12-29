/** The same kinds as KINDS in server/generate.js, with the words people see. */
export const KINDS = {
  positive: { label: 'Normal use', hint: 'What must work' },
  negative: { label: 'Wrong input', hint: 'What must be refused' },
  boundary: { label: 'Limits', hint: 'Values at and just past a limit' },
  permission: { label: 'Roles and access', hint: 'Who may and may not do this' },
  error: { label: 'Failures', hint: 'What happens when something breaks or is interrupted' },
  usability: { label: 'Ease of use', hint: 'Wording, layout, keyboard and small screens' },
};
