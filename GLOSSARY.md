# Family Calendar

A family shares one dashboard to see what is happening today, divide chores, plan meals and keep track of what to buy.

## Language

### Household

**Household** — The group of people who share a schedule, chores, lists, meals, recipes and photos.

**Dashboard** — The shared display for a **Household**. Home brings together today's schedule, the **Next meal** and the chores pinned for today.

**Family member** — One person in the **Household**, with a name, a calendar color and optional other names, such as a nickname or “Mom”.
_Avoid_ “user” and “account” for a person on the dashboard.

**Demo** — A separate sample **Household** where the family can try changes. Resetting the **Demo** leaves the family's own plans intact.

### Calendar

**Calendar source** — One Google calendar the **Household** chooses to show on the **Dashboard**. One person can contribute several calendars, and several people can each contribute a calendar.
_Avoid_ “account” when referring to one calendar.

**Calendar default** — One or more **Family members**, or Everyone, who appear on an **Imported event** when no name in its title matches.

**Title match** — A **Family member** recognized by name, nickname or close spelling in the title of an **Imported event**. An unambiguous match takes precedence over the **Calendar default**.

**Display label** — The person or people an **Event** is for on this **Dashboard**, independent of the Google organizer and guests. A choice for one **Occurrence** takes priority over a choice for its **Series**, then a **Title match**, then the **Calendar default**.

**Imported event** — An **Event** that belongs to a Google **Calendar source**. Google Calendar confirms any change made on the **Dashboard**.

**Editable calendar** — A **Calendar source** where the person connecting it allows the **Household** to make changes and Google grants that person write access. Other sources stay view-only.

**Local event** — An earlier **Event** saved only on this display. These entries remain available for reference, separate from the household’s Google calendars.

**Last refresh** — The last time the **Dashboard** successfully checked a **Calendar source**. A temporary connection failure leaves the previous schedule visible for reference.

**Local day** — A date on the household clock, from one midnight to the next. Today follows that clock even when the family is looking at another date.

**Event** — A commitment on the calendar for one or more **Family members** or the whole **Household**.

**Personal event** — An **Event** for specific **Family members** that appears once on Home and under each of their calendar filters. The whole **Household** can see it.
_Avoid_ “private event”.

**Shared event** — An **Event** for Everyone. A member's calendar filter includes shared events alongside their own, while the Everyone filter shows shared events alone.
_Avoid_ “unassigned event”.

**Timed event** — An **Event** with a start time and a duration, which defaults to one hour for new appointments. An overnight **Timed event** spans every **Local day** it overlaps.

**All-day event** — An **Event** without a start time. A one-off **All-day event** can span several dates, including its last day.

**Series** — A repeating **Event** with a first date and a pattern. It can continue indefinitely, end on an inclusive date or stop after a set number of **Occurrences**.

**Occurrence** — One scheduled instance of a **Series** on a particular date. Moving just that **Occurrence** leaves the other dates alone.
_Avoid_ “series” for a single date.

**Skipped date** — In an earlier **Local event**, a date excluded from a **Series** because the family deleted or changed just that **Occurrence**. A replacement **Event** can still fall on the same date.

### Chores and lists

**Chore** — A responsibility assigned to one **Family member**. A one-off **Chore** stays due until completed, while a repeating one comes due again on each scheduled **Local day**.

**Whole-week chore** — A **Chore** due every **Local day** of one selected week, including the weekend. Each day has its own **Chore completion**.

**Pinned chore** — A **Chore** that appears on Home as well as in Family when due. Both views share the same checkmark.

**Chore completion** — The **Local day** a **Family member** checked off a **Chore**. A completed one-off stays visible for the rest of that day, and a repeating chore starts unchecked the next time it is due.

**Shared list** — A household checklist with an optional family note.

**List item** — An entry on a **Shared list** with an optional quantity and section. Anyone can check it off.
_Avoid_ “chore” for a checklist entry.

**Groceries** — The **Shared list** that receives selected ingredients from recipes, even after the family renames the list.

### Meals and cookbooks

**Mealtime** — Breakfast, Lunch or Dinner on a **Local day**. Moving dinner from 6 to 7 changes the serving time but keeps the same **Mealtime**.

**Planned meal** — What the **Household** intends to eat at a **Mealtime**, with a serving time and either a **Recipe** or a name of its own. Each **Mealtime** holds at most one **Planned meal**.
_Avoid_ “event” for a meal plan.

**Meal swap** — An exchange of two planned meals between occupied mealtimes. Swapping keeps both dishes on the plan, while replacing a meal drops the dish previously planned for the destination.

**Quick meal** — A **Planned meal** named directly, such as “Leftovers”. When the family deletes a **Recipe**, each linked **Planned meal** becomes a **Quick meal** and keeps the dish's name.

**Next meal** — The earliest **Planned meal** due this minute or later, across all mealtimes and dates.

**Cookbooks** — The family's collection of saved recipes, including dishes from physical books and dishes entered by hand.

**Recipe** — A reusable entry in **Cookbooks**. It may include a book title and page number, a **Cookbook page**, ingredients or directions.

**Cookbook page** — A photo or scan attached to a **Recipe** for reading. Its printed ingredients are separate from the ones the family enters for shopping.

**Ingredient** — One line of a **Recipe** that the family can send to **Groceries**. A match, ignoring capitalization and extra spaces, reuses the **List item** and unchecks it without changing its quantity.

**Weekly groceries** — A review of ingredients from breakfast, lunch and dinner plans for the selected week before the family adds items to **Groceries**. Matching lines appear once with a meal count, while “1 cup rice” and “2 cups rice” stay separate.

### Wall display and recovery

**Photo album** — The family's selection of pictures and captions for the slideshow. Attaching a **Cookbook page** to a **Recipe** leaves it out of the album.

**Google Photos selection** — Pictures someone explicitly chooses from Google Photos for the **Household**’s **Photo album**. New pictures need a fresh selection.

**Idle slideshow** — The photo display that starts after inactivity and waits for open editors to close. The first tap returns to the previous view without activating anything underneath.

**Display hours** — The optional time window when the dashboard can keep a plugged-in display awake while active and full screen. The window can run past midnight.
_Avoid_ “wake schedule”.

**Recovery copy** — An earlier version of the **Household** or **Demo** saved automatically on the device. Restoring one leaves **Imported events** alone.

**Backup** — A portable copy of the **Household** or **Demo**, including photos added from files, **Cookbook pages** and any **Local events**. Restoring it leaves the connected **Calendar sources** and **Google Photos selection** on this display alone.
