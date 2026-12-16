// components/ui/theme/dates.ts
import "dayjs/locale/de";
import type { DatesProviderSettings } from "@mantine/dates";

/**
 * App-wide `DatesProvider` settings: every `@mantine/dates` component (date
 * pickers, `WeekPicker`, calendars) renders German month and weekday names,
 * with weeks starting on Monday. Importing this module registers dayjs's `de`
 * locale, which Mantine formats with. Used by the root layout and the
 * Storybook app-providers decorator, so both render the same.
 */
export const datesSettings: DatesProviderSettings = { locale: "de", firstDayOfWeek: 1 };
