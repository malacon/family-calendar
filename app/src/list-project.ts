// Browser settings are public at the installation site. Keep a narrow
// allowlist here, when handling the phone request and in the native server.
export type ListProject = { clientId: string; apiKey: string };

// Family lists for households using the included Google sign-in. The address
// belongs to the same Google project, so a display can open the same sheets.
export const sharedLists = 'https://lists.craigbaker.dev/';
export const validClient = (id: string) =>
  /^\d{3,30}-[a-zA-Z0-9_-]{1,160}\.apps\.googleusercontent\.com$/.test(id);
export const validPickerKey = (key: string) => /^AIza[a-zA-Z0-9_-]{35}$/.test(key);
export const projectNumber = (id: string) => id.split('-')[0];

// A phone creating its own shopping sheet can sign in without using Picker.
// Never save or pass along extra fields from a fetched or restored config.
export function browserProject(input: unknown): ListProject | undefined {
  if (!input || typeof input !== 'object') return;
  const { clientId, apiKey } = input as Partial<ListProject>;
  if (
    typeof clientId === 'string' &&
    validClient(clientId) &&
    typeof apiKey === 'string' &&
    (apiKey === '' || validPickerKey(apiKey))
  )
    return { clientId, apiKey };
}

const storageKey = 'lists.install.public';
export function rememberProject(project: ListProject) {
  const { clientId, apiKey } = project;
  if (!validClient(clientId) || !validPickerKey(apiKey)) throw Error('Check the browser settings.');
  localStorage.setItem(storageKey, JSON.stringify({ clientId, apiKey }));
}
export function forgetProject() {
  localStorage.removeItem(storageKey);
}
export function savedProject(): ListProject | undefined {
  try {
    const project = browserProject(JSON.parse(localStorage.getItem(storageKey) || 'null'));
    if (project?.apiKey) return project;
  } catch {
    // Installing the app without shared settings remains possible.
  }
}
