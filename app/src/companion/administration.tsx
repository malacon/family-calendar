import { useEffect, useRef, useState } from 'preact/hooks';
import { rememberProject } from '../list-project.ts';
import { host } from '../host.ts';
import type { ActiveApp } from '../context.ts';
import { importPhotos } from '../photo-selection.ts';
import { newId, maxPhotos, type Dashboard } from '../domain/model.ts';
import { placeName, searchPlaces, type Place } from '../weather.ts';
import { Admin } from '../views/Admin.tsx';
import { GoogleCalendars } from '../views/Google.tsx';
import { DriveSettings } from '../views/DriveSettings.tsx';
import { Album } from '../views/Photos.tsx';
import type { PhoneRequest, PhoneResponse, SetupProgress, SetupDetails } from './protocol.ts';

type Grant = {
  id: string;
  key: string;
  expires: number;
  allowDrive: boolean;
  photos?: boolean;
  import?: { message: string; complete: boolean; failed: boolean };
  places?: Map<string, Place>;
  searching?: boolean;
  draft?: { id: string; before: string };
};
const revision = (data: Dashboard) => JSON.stringify([data.household, data.members, data.preferences]);
function settings(data: Dashboard): SetupDetails {
  const { servings, weekStart, use24h, startView, idleMinutes } = data.preferences;
  return {
    household: data.household,
    members: data.members.map(({ name, color, aliases }) => ({ name, color, aliases: aliases ?? [] })),
    preferences: { servings, weekStart, use24h, startView, idleMinutes },
  };
}

// One temporary helper at a time. This grant never goes to disk and is
// independent of permission to see events or send pictures.
export function useSetupAccess() {
  const active = useRef<Grant>();
  const [editor, show] = useState('');
  function end(key?: string) {
    if (key && active.current?.key !== key) return;
    if (active.current) void host('endPhoneConsent', { key: active.current.id }).catch(() => {});
    active.current = undefined;
    show('');
  }
  function cancelPhotos(key: string) {
    const session = valid(key);
    if (session?.photos) {
      session.photos = false;
      session.import = undefined;
      void host('endPhoneConsent', { key: session.id }).catch(() => {});
    }
  }
  function allow(key: string, allowDrive = false) {
    end();
    active.current = { id: newId(), key, allowDrive, expires: Date.now() + 10 * 60 * 1000 };
    show(key);
  }
  useEffect(() => {
    const grant = active.current;
    if (!grant) return;
    const alarm = window.setTimeout(
      () => {
        if (active.current === grant) end();
      },
      Math.max(0, grant.expires - Date.now()),
    );
    return () => clearTimeout(alarm);
  }, [editor]);
  function valid(key: string) {
    const grant = active.current;
    if (grant?.key === key && grant.expires > Date.now()) return grant;
  }
  function progress(key: string, app: ActiveApp): SetupProgress | undefined {
    const session = valid(key);
    if (!session) return;
    return {
      session: session.id,
      remainingMs: Math.max(0, session.expires - Date.now()),
      city: app.weather.place ? placeName(app.weather.place) : undefined,
      calendars: !!app.google.sources.length,
      drive: app.drive.linked,
      allowDrive:
        session.allowDrive && (!app.google.driveKey || (app.google.driveFromPhone && app.drive.linked)),
      album: !!app.album.length,
      // Google only lets a phone sign the display in through a client from the
      // household's own project. The included sign-in runs on the display.
      phoneSignIn:
        !app.google.included ||
        !!app.google.ownClient ||
        !!app.google.driveFromPhone ||
        app.google.accounts.some((account) => account.fromPhone),
    };
  }
  async function handle(key: string, body: PhoneRequest, app: ActiveApp): Promise<PhoneResponse> {
    const session = valid(key);
    if (!session) return { status: 'forbidden' };
    if (body.action === 'finishSetup') {
      end(key);
      return { status: 'saved' };
    }
    if (body.action === 'prepareLists') {
      if (!progress(key, app)?.allowDrive) return { status: 'forbidden' };
      rememberProject(body);
      return { status: 'saved' };
    }
    if (body.action === 'shareGooglePhotos') {
      if (!session.photos) return { status: 'forbidden' };
      if (!session.import) {
        if (app.busy || app.google.refreshing || document.querySelector('dialog[open]'))
          return { status: 'retry' };
        const job = (session.import = {
          message: 'Preparing photos…',
          complete: false,
          failed: false,
        } as NonNullable<Grant['import']>);
        const canceled = () => valid(key) !== session || job !== session.import;
        // No image bytes or file names go back to the phone. Preparing a
        // large album can outlive an individual companion HTTP request.
        void app
          .task(async () => {
            job.message = await importPhotos(
              app,
              false,
              (text) => (job.message = text),
              canceled,
              session.id,
            );
          })
          .then(async (ok) => {
            if (canceled()) return;
            if (!ok) {
              job.failed = true;
              return;
            }
            if (!app.album.length && app.data.preferences.showSamples)
              await app.change((d) => {
                d.preferences.showSamples = false;
              });
            job.complete = true;
          });
      }
      if (session.import.failed) return { status: 'googleProblem' };
      return {
        status: 'photoProgress',
        message: session.import.message,
        complete: session.import.complete,
      };
    }
    if (body.action === 'addCalendarLink') {
      if (app.busy || app.google.refreshing || document.querySelector('dialog[open]'))
        return { status: 'retry' };
      try {
        await app.google.run({
          action: 'addLink',
          content: body.link,
          name: body.name,
          memberIds: [],
        });
        return { status: 'saved' };
      } catch (reason) {
        // These messages never repeat the link.
        return {
          status: 'linkProblem',
          message: reason instanceof Error ? reason.message : 'Check the link and try again.',
        };
      }
    }
    if (body.action === 'cancelGoogle') {
      session.photos = false;
      session.import = undefined;
      await host('endPhoneConsent', { key: session.id });
      return { status: 'saved' };
    }
    if (
      body.action === 'beginGoogle' ||
      body.action === 'reviewGoogle' ||
      body.action === 'shareGoogle' ||
      body.action === 'shareDrive'
    ) {
      if (
        (body.action === 'shareDrive' || (body.action === 'beginGoogle' && body.purpose === 'drive')) &&
        !progress(key, app)?.allowDrive
      )
        return { status: 'forbidden' };
      try {
        if (body.action === 'shareDrive') {
          if (app.busy || app.drive.running) return { status: 'retry' };
          const result = await app.google.run({
            action: 'shareDrive',
            key: session.id,
            file: body.sheet,
          });
          if (!result.driveKey) return { status: 'googleProblem' };
          app.drive.attach(result.driveKey);
          return { status: 'saved' };
        }
        if (body.action === 'shareGoogle') {
          if (app.busy || app.google.refreshing) return { status: 'retry' };
          await app.google.run({ action: 'shareGoogle', key: session.id, keys: body.keys });
          void app.google.run({ action: 'refresh' }).catch(() => {});
          return { status: 'saved' };
        }
        if (body.action === 'beginGoogle') {
          if (session.import && !session.import.complete && !session.import.failed)
            return { status: 'retry' };
          session.photos = body.purpose === 'photos';
          session.import = undefined;
          if (session.photos && app.album.length >= maxPhotos) return { status: 'full' };
        }
        const result =
          body.action === 'beginGoogle'
            ? await host('beginGoogle', {
                google: {
                  key: session.id,
                  content: body.purpose,
                  limit: session.expires - Date.now(),
                  index: maxPhotos - app.album.length,
                },
              })
            : await host('reviewGoogle', { google: { key: session.id } });
        if (valid(key) !== session) {
          await host('endPhoneConsent', { key: session.id });
          return { status: 'forbidden' };
        }
        return result;
      } catch {
        return { status: 'googleProblem' };
      }
    }
    if (body.action === 'findCity') {
      if (session.searching) return { status: 'retry' };
      session.searching = true;
      try {
        const results = await searchPlaces(body.query);
        if (valid(key) !== session) return { status: 'forbidden' };
        session.places = new Map(results.slice(0, 12).map((place) => [newId(), place]));
        return {
          status: 'cities',
          places: [...session.places].map(([id, place]) => ({ id, name: placeName(place) })),
        };
      } finally {
        session.searching = false;
      }
    }
    if (body.action === 'chooseCity') {
      if (app.busy || document.querySelector('dialog[open]')) return { status: 'retry' };
      const match = body.choice ? session.places?.get(body.choice) : undefined;
      if (body.choice && !match) return { status: 'invalid' };
      app.weather.select(match);
      session.places = undefined;
      return { status: 'saved' };
    }
    if (body.action === 'setupDetails') {
      session.draft = { id: newId(), before: revision(app.data) };
      return { status: 'settings', revision: session.draft.id, details: settings(app.data) };
    }
    if (body.action === 'saveSetup') {
      if (session.draft?.id !== body.revision || session.draft.before !== revision(app.data))
        return { status: 'changed' };
      if (
        body.members.length < app.data.members.length ||
        new Set(body.members.map((p) => p.name.toLowerCase())).size !== body.members.length
      )
        return { status: 'invalid' };
      if (app.busy || document.querySelector('dialog[open]')) return { status: 'retry' };
      const saved = await app.change((d) => {
        d.household = body.household;
        // Existing members retain their event, chore and pairing identities.
        d.members = body.members.map((person, i) => ({ ...person, id: d.members[i]?.id ?? newId() }));
        d.preferences = { ...d.preferences, ...body.preferences, servings: body.preferences.servings };
      }, 'Household settings saved');
      if (saved) session.draft = undefined;
      return { status: saved ? 'saved' : 'retry' };
    }
    if (body.action === 'onDisplay') {
      if (app.busy || document.querySelector('dialog[open]')) return { status: 'retry' };
      const panel =
        body.step === 'calendars' ? (
          <GoogleCalendars />
        ) : body.step === 'drive' ? (
          <DriveSettings />
        ) : (
          <Album />
        );
      app.open(<Admin>{panel}</Admin>);
      return { status: 'opened' };
    }
    return { status: 'invalid' };
  }
  return { allow, end, editor, progress, handle, cancelPhotos };
}
