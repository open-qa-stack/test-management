// Foundations: the tokens, the icons and the marks everything else is drawn with.
export { Icon, type IconName, type IconSize } from "./foundations/icon.tsx";
export { Mark, Monogram, type MarkProps, type MarkState, type MonogramProps } from "./foundations/mark.tsx";
export { Swatch, type SwatchProps } from "./foundations/swatch.tsx";

// Components: the parts of a screen, which know nothing of what the console is about.
export { Button, IconButton, type ButtonProps, type ButtonVariant, type IconButtonProps } from "./components/button.tsx";
export { Card, Overline, type CardProps } from "./components/card.tsx";
export {
  Checkbox,
  ChoiceCard,
  Field,
  RadioCard,
  SearchField,
  Select,
  TextArea,
  TextInput,
  type Choice,
  type ChoiceCardProps,
  type FieldProps,
  type SearchFieldProps,
} from "./components/field.tsx";
export { OutcomeBar, Progress, Score, Stat, type OutcomeBarProps, type ScoreProps, type StatProps } from "./components/figures.tsx";
export {
  FilterSelect,
  Filters,
  Segmented,
  Steps,
  Tabs,
  Toggles,
  type FilterItem,
  type FilterSelectProps,
  type Step,
  type ToggleItem,
} from "./components/navigation.tsx";
export { Dialog, SelectionBar, SidePanel, type OverlayProps } from "./components/overlays.tsx";
export { Facts, ListRow, type ListRowProps } from "./components/rows.tsx";
export { Table, type TableColumn, type TableLine, type TableProps } from "./components/table.tsx";
export { IconTile, type IconTileProps } from "./components/icon-tile.tsx";
export { OutcomeIcon, type OutcomeIconProps } from "./components/outcome-icon.tsx";
export { Disclosure, type DisclosureProps } from "./components/disclosure.tsx";
export { Tree, TreeHeading, TreeItem, type TreeItemProps, type TreeProps } from "./components/tree.tsx";
export { CategoryLabel, Count, Kbd, OutcomeBadge, Status, Tag, type CategoryLabelProps, type Outcome, type StatusTone } from "./components/status.tsx";

// Patterns: the arrangements of components that recur from screen to screen.
export { BrowserWindow, type BrowserMoves, type BrowserWindowProps } from "./patterns/browser-window.tsx";
export { EmbeddedView, type EmbeddedViewProps } from "./patterns/embedded-view.tsx";
export { MetaLine, PageHeader, type Crumb, type PageHeaderProps } from "./patterns/page-header.tsx";
export { EmptyState, Notice, type EmptyStateProps, type NoticeProps } from "./patterns/states.tsx";
