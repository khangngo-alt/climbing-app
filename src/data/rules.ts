export const RULES = [
  'Cheer people on. No harassment, hate or bullying.',
  'Only post videos of people who are OK with being filmed.',
  'No nudity, violence or spam.',
  'Climb within your limits. Nobody needs a video of an injury.',
];

// TODO before submitting to Apple: put a real address here. Apple requires
// published contact information for apps with user-generated content.
export const SUPPORT_EMAIL: string = 'support@example.com';
/** False until there's a real address, so nobody writes to one that doesn't exist. */
export const SUPPORT_READY = !SUPPORT_EMAIL.endsWith('@example.com');
/** An invite link, such as https://discord.gg/... Until it's filled in, the app says "coming soon". */
export const DISCORD_URL: string = '';
