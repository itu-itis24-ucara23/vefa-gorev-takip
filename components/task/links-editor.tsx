"use client";

import { Link2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n/tr";

/** Bir veya birden fazla URL girişi. Boş satırlar kaydederken atılır. */
export function LinksEditor({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (links: string[]) => void;
  disabled?: boolean;
}) {
  const rows = value.length ? value : [""];
  return (
    <div className="space-y-2">
      {rows.map((link, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <Link2 className="size-4 shrink-0 text-muted-foreground" />
          <Input
            type="text"
            inputMode="url"
            autoComplete="off"
            value={link}
            placeholder={t.task.placeholders.link}
            disabled={disabled}
            onChange={(e) => {
              const next = [...rows];
              next[i] = e.target.value;
              onChange(next);
            }}
          />
          {(rows.length > 1 || link) && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t.task.removeLink}
              disabled={disabled}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          )}
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() => onChange([...rows, ""])}
      >
        <Plus />
        {t.task.addLink}
      </Button>
    </div>
  );
}
