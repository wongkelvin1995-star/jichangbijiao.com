"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { BrandSummary } from "@/lib/view-models";

import { BrandIcon } from "../brand/BrandIcon";

import styles from "./compare.module.css";

/** 选择器只需要这几个字段，品牌数据一律由上层传入 */
export type PickerBrand = Pick<BrandSummary, "slug" | "name" | "nameEn" | "aliases" | "icon" | "isExample">;

/** 中文名、英文名、别名与 slug 都能搜到 */
function matches(brand: PickerBrand, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [brand.name, brand.nameEn ?? "", brand.slug, ...brand.aliases].join(" ").toLowerCase().includes(needle);
}

/**
 * 搜索式品牌选择器：输入文字筛选，上下键移动，Enter 选中，Esc 关闭。
 * 选项列表里显示品牌图标与中英文名称。已经在另一侧的品牌会标出来，选中后由上层把两侧互换，
 * 所以两个选择器不会出现同一个品牌。
 */
export function BrandPicker({
  label,
  brands,
  value,
  otherSlug,
  onSelect,
  onIntent,
}: {
  label: string;
  brands: PickerBrand[];
  /** 当前选中的品牌 slug */
  value: string;
  /** 另一个选择器当前选中的品牌 slug */
  otherSlug?: string;
  onSelect: (slug: string) => void;
  /** 列表展开时，鼠标移到或用方向键移到某个选项上就调用一次，上层可以借此提前载入这个品牌的资料（审计 PF-01） */
  onIntent?: (slug: string) => void;
}) {
  const uid = useId();
  const inputId = `${uid}-input`;
  const listId = `${uid}-list`;
  const hintId = `${uid}-hint`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = brands.find((b) => b.slug === value) ?? null;
  const options = useMemo(() => brands.filter((b) => matches(b, query)), [brands, query]);
  const activeId = open && options[active] ? `${uid}-opt-${options[active].slug}` : undefined;

  // 点击选择器以外的地方就关闭
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // 键盘移动时把当前项滚进可见范围
  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  // 当前项变了（鼠标移入、方向键、输入筛选）就告诉上层，读者多半接着就选它
  const intentSlug = open ? options[active]?.slug : undefined;
  useEffect(() => {
    if (intentSlug) onIntent?.(intentSlug);
  }, [intentSlug, onIntent]);

  const openList = () => {
    const index = options.findIndex((b) => b.slug === value);
    setActive(index >= 0 ? index : 0);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const pick = (slug: string) => {
    onSelect(slug);
    close();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      if (!options.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((prev) => (prev + step + options.length) % options.length);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      if (!open) return;
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : options.length - 1);
      return;
    }
    if (event.key === "Enter") {
      if (!open) return;
      event.preventDefault();
      const option = options[active];
      if (option) pick(option.slug);
      return;
    }
    if (event.key === "Escape") {
      if (!open) return;
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Tab" && open) close();
  };

  return (
    <div className={styles.combo} ref={rootRef}>
      <label htmlFor={inputId} className="label">
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-describedby={hintId}
        autoComplete="off"
        value={open ? query : (selected?.name ?? "")}
        placeholder={selected ? selected.name : "输入品牌名称搜索"}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={openList}
        onClick={openList}
        onKeyDown={onKeyDown}
      />
      <p id={hintId} className="mt-1.5 text-xs text-muted">
        输入中文名、英文名或别名筛选，上下键移动，Enter 选中。
      </p>

      {open ? (
        <ul className={styles.list} id={listId} role="listbox" aria-label={label}>
          {options.length ? (
            options.map((brand, index) => {
              const isOther = brand.slug === otherSlug;
              return (
                <li
                  key={brand.slug}
                  id={`${uid}-opt-${brand.slug}`}
                  role="option"
                  aria-selected={brand.slug === value}
                  className={`${styles.option} ${index === active ? styles.optionActive : ""}`}
                  title={isOther ? "这个品牌在另一侧，选中后两侧互换" : undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(brand.slug)}
                >
                  <BrandIcon name={brand.name} icon={brand.icon} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text">{brand.name}</span>
                    {brand.nameEn ? <span className="block truncate text-xs text-muted">{brand.nameEn}</span> : null}
                  </span>
                  {brand.isExample ? <span className="badge-secondary shrink-0">演示数据</span> : null}
                  {brand.slug === value ? <span className="badge-primary shrink-0">当前</span> : null}
                  {isOther ? <span className="badge-neutral shrink-0">另一侧</span> : null}
                </li>
              );
            })
          ) : (
            <li role="option" aria-selected={false} aria-disabled={true} className={`${styles.empty} text-sm text-muted`}>
              没有匹配的品牌，换一个关键词试试。
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
