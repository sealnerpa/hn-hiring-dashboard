import { Card, Input, Select, Switch, Button, Icon } from "animal-island-ui"

export const SEARCH_INPUT_ID = "filterbar-search-input"

export type Filters = {
  search: string
  company: string
  location: string
  tag: string
  remoteOnly: boolean
}

type Props = {
  filters: Filters
  onChange: (next: Filters) => void
  availableTags: string[]
  onReset: () => void
}

export function FilterBar({
  filters,
  onChange,
  availableTags,
  onReset,
}: Props) {
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    onChange({ ...filters, [key]: value })
  }

  const hasActiveFilter =
    !!filters.search ||
    !!filters.company ||
    !!filters.location ||
    !!filters.tag ||
    filters.remoteOnly

  const tagOptions = [
    { key: "", label: "Any tech" },
    ...availableTags.map((t) => ({ key: t, label: t })),
  ]

  return (
    <Card color="default" className="!p-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-end">
        <Field
          htmlFor={SEARCH_INPUT_ID}
          label="Search"
          icon={<Icon name="icon-critterpedia" size={14} />}
        >
          <Input
            id={SEARCH_INPUT_ID}
            placeholder="Search any text…"
            value={filters.search}
            allowClear
            onChange={(e) => update("search", e.target.value)}
            onClear={() => update("search", "")}
          />
        </Field>

        <Field
          htmlFor="filterbar-company"
          label="Company"
          icon={<Icon name="icon-shopping" size={14} />}
        >
          <Input
            id="filterbar-company"
            placeholder="e.g. Apple"
            value={filters.company}
            allowClear
            onChange={(e) => update("company", e.target.value)}
            onClear={() => update("company", "")}
          />
        </Field>

        <Field
          htmlFor="filterbar-location"
          label="Location"
          icon={<Icon name="icon-map" size={14} />}
        >
          <Input
            id="filterbar-location"
            placeholder="e.g. Berlin"
            value={filters.location}
            allowClear
            onChange={(e) => update("location", e.target.value)}
            onClear={() => update("location", "")}
          />
        </Field>

        <Field
          label="Tech"
          icon={<Icon name="icon-design" size={14} />}
        >
          <Select
            value={filters.tag}
            onChange={(key) => update("tag", key)}
            options={tagOptions}
            placeholder="Any tech"
          />
        </Field>

        <div className="flex items-center gap-4 lg:pb-1">
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--c-text)]">
            <Switch
              checked={filters.remoteOnly}
              onChange={(checked) => update("remoteOnly", checked)}
              size="small"
            />
            Remote
          </label>
          {hasActiveFilter && (
            <Button type="text" size="small" onClick={onReset}>
              Clear
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

function Field({
  label,
  icon,
  htmlFor,
  children,
}: {
  label: string
  icon?: React.ReactNode
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--c-muted)] uppercase"
      >
        {icon}
        {label}
      </label>
      {children}
    </div>
  )
}
