import { HomeWeather, ForecastIcon } from './Weather.tsx';
import { CalendarStatus } from './Google.tsx';
import { AddEvent } from './GoogleEvent.tsx';
import { useApp } from '../context.ts';
import { clock, dayNumber, fmt, isDay, relativeDay, weekDays } from '../domain/dates.ts';
import { due, homeChores, mealName, nextMeal, suggestedDinner } from '../domain/planner.ts';
import { Button, DemoMark, Empty } from '../ui.tsx';
import { Icon } from '../icons.tsx';
import { EventRows } from './Events.tsx';
import { ChoreLine } from './Family.tsx';
import { Settings } from './Settings.tsx';
import { Admin } from './Admin.tsx';
import { MealEditor } from './Meals.tsx';

function SampleWeather() {
  return (
    <div class="weather" aria-label="Sample weather, 68 degrees and partly cloudy">
      <svg aria-hidden="true" viewBox="0 0 50 50">
        <circle cx="29" cy="19" r="14" fill="#f7b433" />
        <path
          fill="white"
          stroke="#bcc9d3"
          d="M10 42C-2 42 0 26 9 26C12 11 32 14 34 26C49 24 49 42 37 42Z"
        />
      </svg>
      <strong>68°</strong>
      <div>
        Partly cloudy<small>Sample weather</small>
      </div>
    </div>
  );
}

function MealCard() {
  const { data, go, open, today, time } = useApp();
  const next = nextMeal(data, today, time);
  const title = next && mealName(data, next);
  const label =
    next &&
    [
      next.day !== today && relativeDay(next.day, today),
      next.slot,
      clock(next.time, data.preferences.use24h),
    ]
      .filter(Boolean)
      .join(' · ');
  const openMeal = () => {
    if (next) go('Meals', { day: next.day, slot: next.slot });
    else open(<MealEditor day={suggestedDinner(data, today, time)} slot="Dinner" />);
  };
  return (
    <button type="button" class="panel next-meal" onClick={openMeal}>
      <img src="assets/farm.svg" class="farm" alt="" />
      {next ? (
        <span class="meal-copy">
          <span class="meal-kicker">{label}</span>
          <strong class={title && title.length > 35 ? 'long' : ''}>{title}</strong>
        </span>
      ) : (
        <span class="meal-copy unplanned">
          <span class="meal-kicker">Nothing planned yet</span>
          <span class="plan-action">
            <Icon name="plus" /> Plan a meal
          </span>
        </span>
      )}
    </button>
  );
}

export function Home() {
  const { data, workspace, today, time, open, go, fullscreen, toggleFullscreen, phones } = useApp();
  const chores = homeChores(data, today);
  const count = chores.filter((chore) => chore.doneOn === today).length;
  const week = weekDays(today, data.preferences.weekStart);
  return (
    <>
      <header class="page-heading home-heading">
        <div class="heading-text">
          <h1>{fmt(today)}</h1>
          <div class="subtitle">
            <time>{clock(time, data.preferences.use24h)}</time>
            <span aria-hidden="true">·</span>
            <span class="cut">{data.household}</span>
            {phones.address && (
              <span
                role="img"
                class="sharing-status"
                aria-label="Phone sharing on"
                title="Manage sharing in Settings"
              >
                <Icon name="phone" />
                Sharing
              </span>
            )}
            <DemoMark
              onClick={() =>
                open(
                  <Admin>
                    <Settings />
                  </Admin>,
                )
              }
            />
          </div>
        </div>
        <div class="toolbar">
          {workspace === 'demo' ? <SampleWeather /> : <HomeWeather />}
          <CalendarStatus />
          <AddEvent day={today} />
          <Button
            kind="text"
            label={fullscreen ? 'Exit full screen' : 'Full screen'}
            icon={fullscreen ? 'collapse' : 'expand'}
            onClick={toggleFullscreen}
          />
          <Button
            kind="text"
            icon="settings"
            label="Settings"
            onClick={() =>
              open(
                <Admin>
                  <Settings />
                </Admin>,
              )
            }
          />
        </div>
      </header>
      <main class="home-grid">
        <section class="panel today-panel" aria-label="Today’s schedule">
          <div class="panel-heading">
            <h2>Today’s schedule</h2>
            <Button
              kind="text"
              label="Calendar for today"
              onClick={() => go('Calendar', { day: today, mode: 'Agenda' })}
            >
              Calendar <Icon name="next" />
            </Button>
          </div>
          <div class="week-strip">
            {week.map((day) => (
              <button
                type="button"
                key={day}
                aria-current={today === day ? 'date' : undefined}
                disabled={!isDay(day)}
                aria-description={fmt(day, 'fullYear')}
                onClick={() => go('Calendar', { day, mode: 'Agenda' })}
              >
                <span>{fmt(day, 'dow')}</span>
                {dayNumber(day)}
                <ForecastIcon day={day} />
              </button>
            ))}
          </div>
          <EventRows day={today} compact />
        </section>
        <div class="home-side">
          <MealCard />
          <section class="panel home-chores" aria-label="Around the house">
            <div class="panel-heading">
              <h2>
                <button type="button" onClick={() => go('Family')}>
                  Around the house
                </button>
              </h2>
              {chores.length > 0 && (
                <small>
                  {count} of {chores.length} done
                </small>
              )}
            </div>
            {chores.length ? (
              <div class="scroll chores-scroll">
                {chores.map((c) => (
                  <ChoreLine key={c.id} chore={c} home />
                ))}
              </div>
            ) : (
              <Empty
                icon="Family"
                action={
                  <Button kind="text" onClick={() => go('Family')}>
                    Open Family
                  </Button>
                }
              >
                {data.chores.some((c) => due(c, today))
                  ? 'No chores pinned for today'
                  : 'No chores due today'}
              </Empty>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
