"use client";

import { ChevronDown, Tag, UserRound, X } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TagBadge } from "@/components/task/badges";
import type { BoardFilters } from "@/lib/board-filters";
import { t } from "@/lib/i18n/tr";
import { displayName } from "@/lib/permissions";
import type { Person, TagInfo, TeamInfo } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { WeekPicker } from "./week-picker";

const EVERYONE = "__everyone";

export function FilterBar({
  filters,
  teams,
  tagsByTeam,
  people,
  isAdmin,
  onChange,
  disabled,
  vertical = false,
}: {
  /** Mobil "Filtreler" sheet'inde alt alta, tam genişlik */
  vertical?: boolean;
  filters: BoardFilters;
  teams: TeamInfo[];
  tagsByTeam: Record<string, TagInfo[]>;
  /** Seçili ekip(ler)in üyeleri */
  people: Person[];
  isAdmin: boolean;
  onChange: (next: BoardFilters) => void;
  disabled?: boolean;
}) {
  const selectedTeams = filters.team === "all" ? teams : teams.filter((tm) => tm.slug === filters.team);
  const availableTags = selectedTeams.flatMap((tm) => tagsByTeam[tm.id] ?? []);

  const teamItems = [
    ...(teams.length > 1 || isAdmin
      ? [{ value: "all", label: isAdmin ? t.teams.all : t.teams.mine }]
      : []),
    ...teams.map((tm) => ({ value: tm.slug, label: tm.name })),
  ];

  const personItems = [
    { value: EVERYONE, label: t.board.filters.everyone },
    { value: "me", label: t.board.filters.onlyMine },
    { value: "none", label: t.board.filters.unassigned },
    ...people.map((p) => ({ value: p.id, label: displayName(p) })),
  ];

  function setTeam(team: string) {
    const nextTeams = team === "all" ? teams : teams.filter((tm) => tm.slug === team);
    const allowedTags = new Set(nextTeams.flatMap((tm) => (tagsByTeam[tm.id] ?? []).map((tg) => tg.id)));
    onChange({
      ...filters,
      team,
      tags: filters.tags.filter((id) => allowedTags.has(id)),
      // Belirli bir kişi seçiliyse sıfırlanır (yeni ekipte olmayabilir); me / none korunur
      person: filters.person === "me" || filters.person === "none" ? filters.person : null,
    });
  }

  function toggleTag(id: string, checked: boolean) {
    const tags = checked ? [...filters.tags, id] : filters.tags.filter((x) => x !== id);
    onChange({ ...filters, tags });
  }

  const hasExtraFilters = filters.tags.length > 0 || !!filters.person;

  return (
    <div
      className={cn(
        vertical
          ? "flex flex-col items-stretch gap-3 [&>[data-slot=select-trigger]]:w-full"
          : "flex flex-wrap items-center gap-2",
      )}
      aria-busy={disabled}
    >
      {/* Ekip */}
      {teamItems.length > 1 ? (
        <Select
          items={teamItems}
          value={filters.team}
          onValueChange={(value) => value && setTeam(value)}
        >
          <SelectTrigger size="sm" aria-label={t.board.filters.team} className="min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {teamItems.map((item, i) => (
              <Fragment key={item.value}>
                {i === 1 && teamItems[0].value === "all" && <SelectSeparator />}
                <SelectItem value={item.value}>
                  {item.value !== "all" && (
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: teams.find((tm) => tm.slug === item.value)?.color }}
                    />
                  )}
                  {item.label}
                </SelectItem>
              </Fragment>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-sm">
          <span className="size-2 rounded-full" style={{ backgroundColor: teams[0]?.color }} />
          {teams[0]?.name}
        </span>
      )}

      {/* Hafta */}
      <WeekPicker
        value={filters.week}
        onChange={(week) => onChange({ ...filters, week })}
        allowAll
        className={cn("rounded-lg border px-1 py-0.5", vertical && "flex-wrap justify-between")}
      />

      {/* Etiket (çoklu seçim) */}
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant={filters.tags.length ? "secondary" : "outline"}
              size="sm"
              className={cn(vertical && "justify-start [&>svg:last-child]:ml-auto")}
              aria-label={t.board.filters.tags}
            />
          }
        >
          <Tag />
          {filters.tags.length ? t.board.filters.tagsSelected(filters.tags.length) : t.board.filters.tags}
          <ChevronDown className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className={cn("w-64", vertical && "w-(--anchor-width)")}>
          {availableTags.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.board.filters.noTags}</p>
          ) : (
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {selectedTeams.map((team) => {
                const teamTags = tagsByTeam[team.id] ?? [];
                if (teamTags.length === 0) return null;
                return (
                  <div key={team.id} className="space-y-1">
                    {selectedTeams.length > 1 && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span className="size-2 rounded-full" style={{ backgroundColor: team.color }} />
                        {team.name}
                      </div>
                    )}
                    {teamTags.map((tag) => (
                      <label
                        key={tag.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 hover:bg-muted"
                      >
                        <Checkbox
                          checked={filters.tags.includes(tag.id)}
                          onCheckedChange={(checked) => toggleTag(tag.id, checked)}
                        />
                        <TagBadge tag={tag} />
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
          {filters.tags.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              onClick={() => onChange({ ...filters, tags: [] })}
            >
              {t.board.filters.clearTags}
            </Button>
          )}
        </PopoverContent>
      </Popover>

      {/* Kişi */}
      <Select
        items={personItems}
        value={filters.person ?? EVERYONE}
        onValueChange={(value) =>
          onChange({ ...filters, person: !value || value === EVERYONE ? null : value })
        }
      >
        <SelectTrigger
          size="sm"
          aria-label={t.board.filters.person}
          className={cn("min-w-32", filters.person && "bg-secondary")}
        >
          <UserRound className="text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {personItems.map((item, i) => (
            <Fragment key={item.value}>
              {i === 3 && <SelectSeparator />}
              <SelectItem value={item.value}>{item.label}</SelectItem>
            </Fragment>
          ))}
        </SelectContent>
      </Select>

      <Button
        variant={filters.person === "me" ? "secondary" : vertical ? "outline" : "ghost"}
        size="sm"
        aria-pressed={filters.person === "me"}
        onClick={() => onChange({ ...filters, person: filters.person === "me" ? null : "me" })}
      >
        {t.board.filters.onlyMine}
      </Button>

      {hasExtraFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => onChange({ ...filters, tags: [], person: null })}
        >
          <X />
          {t.board.filters.clear}
        </Button>
      )}
    </div>
  );
}
