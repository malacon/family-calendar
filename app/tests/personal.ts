import { expect, type Page } from '@playwright/test';
import { type GoogleExample, configure, closeCalendarSettings } from './google.ts';
import { DriveExample } from './drive.ts';
import { button, action, field, nav, top, setting } from './windows/fixtures.ts';

export function personalExample(google: GoogleExample) {
  const archive = new DriveExample(google);
  const state = {
    id: 'alex-day',
    rows: [['Family Calendar chores 1']],
    plan: '',
    writes: 0,
    reads: 0,
    private: false,
    editor: 'alex-user',
    broad: false,
    created: false,
  };
  const previous = google.answer.bind(google);
  google.answer = async (req) => {
    const { id } = state;
    const path = decodeURIComponent(req.url.pathname);
    if (req.url.host === 'www.googleapis.com' && path === '/drive/v3/files/' + id) {
      expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
      if (req.method === 'PATCH') {
        expect(JSON.parse(req.body)).toEqual({ writersCanShare: false });
        state.private = true;
      } else expect(req.method).toBe('GET');
      return {
        data: {
          id,
          trashed: false,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          ownedByMe: true,
          writersCanShare: !state.private,
          permissions: [
            { id: 'owner', type: 'user', role: 'owner' },
            ...(state.editor ? [{ id: state.editor, type: 'user', role: 'writer' }] : []),
            ...(state.broad ? [{ id: 'link', type: 'anyone', role: 'reader' }] : []),
          ],
        },
      };
    }
    if (req.url.host !== 'sheets.googleapis.com') return previous(req);
    expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
    if (path === '/v4/spreadsheets') {
      expect(req.method).toBe('POST');
      const sheets = JSON.parse(req.body).sheets;
      expect(sheets.map((s: any) => s.properties.title)).toEqual(['Plan', 'Checks']);
      expect(sheets[1].data[0].rowData[0].values[0].userEnteredValue.stringValue).toBe(state.rows[0][0]);
      expect(req.body).not.toMatch(/Alex|Evan|Devon|fish|milk/i);
      state.created = true;
      return { data: { spreadsheetId: id } };
    }
    if (path === '/v4/spreadsheets/' + id + '/values:batchGet') {
      expect(req.url.searchParams.getAll('ranges')).toEqual(['Plan!A1', 'Checks!A1:A']);
      expect(req.url.searchParams.get('valueRenderOption')).toEqual('FORMULA');
      state.reads++;
      return {
        data: {
          spreadsheetId: id,
          valueRanges: [state.plan ? { values: [[state.plan]] } : {}, { values: state.rows }],
        },
      };
    }
    expect(path).toBe('/v4/spreadsheets/' + id + '/values/Plan!A1');
    expect(req.method).toBe('PUT');
    expect(req.url.searchParams.get('valueInputOption')).toBe('RAW');
    expect(state.private).toBe(true);
    expect(state.broad).toBe(false);
    state.plan = JSON.parse(req.body).values[0][0];
    state.writes++;
    return { data: { spreadsheetId: id, updatedRows: 1 } };
  };
  return { state, archive };
}

// Family lists sends the owner to Google Drive first, then returns here.
export async function connectDrive(p: Page) {
  await action(p, 'Set up Google Drive').click();
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 16000 });
  await action(p, 'Close').click();
  await expect(top(p)).toHaveAccessibleName('Family lists');
}

export async function shareDay(p: Page) {
  await configure(p);
  await closeCalendarSettings(p);
  await nav(p, 'Family');
  for (const [name, title] of [
    ['Alex', 'Feed the fish'],
    ['Devon', 'Tax returns'],
  ]) {
    await button(p, 'Chore').click();
    await field(p, 'Chore').fill(title);
    await field(p, 'Assigned to').selectOption({ label: name });
    await field(p, 'Repeat').selectOption('daily');
    await action(p, 'Add chore').click();
  }
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await setting(p, 'Family lists');
  await connectDrive(p);
  await action(p, 'Share a personal week').click();
  await field(p, 'Family member').selectOption({ label: 'Alex' });
  await expect(field(p, 'Include meal names and times')).not.toBeChecked();
  await action(p, 'Create private sheet').click();
}
