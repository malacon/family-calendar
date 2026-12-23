import { useState } from 'preact/hooks';

export const googleRedirectAddress = () => location.origin + '/google-return';

type Purpose = 'display' | 'lists' | 'prepare';

// Only registration addresses belong here. Never use the current query,
// fragment, a pairing link, a project key or an OAuth response.
export function GoogleAddresses({ forApp }: { forApp: Purpose }) {
  const [reply, report] = useState<{ name: string; text: string }>();
  async function copy(name: string, value: string) {
    report(undefined);
    try {
      await navigator.clipboard.writeText(value);
      report({ name, text: name + ' copied.' });
    } catch {
      report({ name, text: 'Select the address above and copy it.' });
    }
  }
  function row(name: string, label: string, value: string) {
    return (
      <div class="google-address">
        <small>{label}</small>
        <code class="copy-address" dir="ltr">
          {value}
        </code>
        <button type="button" class="minimal" onClick={() => void copy(name, value)}>
          Copy {name[0].toLowerCase() + name.slice(1)}
        </button>
        <span aria-live="polite">{reply?.name === name && reply.text}</span>
      </div>
    );
  }
  if (forApp === 'display')
    return row('Redirect URI', 'Authorized redirect URI', googleRedirectAddress());
  const origin = forApp === 'prepare' ? 'https://' + location.hostname + ':8749' : location.origin;
  return (
    <>
      {row('Origin', 'Authorized JavaScript origin', origin)}
      {row('Website rule', 'Website restriction for the Picker key', origin + '/*')}
    </>
  );
}
