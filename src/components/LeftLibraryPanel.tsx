import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import { CATEGORY_LABELS, COMPONENT_CATALOG } from '../core/catalog';
import { STRATEGY_TEMPLATES } from '../core/templates';
import type { ComponentCatalogItem, ComponentCategory, StrategyTemplate } from '../core/types';

interface LeftLibraryPanelProps {
  activeTemplateId: string;
  onSelectTemplate: (template: StrategyTemplate) => void;
  onAddComponent: (item: ComponentCatalogItem) => void;
}

const ORDERED_CATEGORIES: ComponentCategory[] = [
  'trigger',
  'indicator',
  'candlestick',
  'structure',
  'ml',
  'logic',
  'risk',
  'order',
];

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  activeTemplateId,
  onSelectTemplate,
  onAddComponent,
}) => {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<ComponentCategory, boolean>>({
    trigger: true,
    indicator: true,
    candlestick: false,
    structure: false,
    ml: false,
    logic: true,
    risk: true,
    order: true,
  });

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COMPONENT_CATALOG;
    return COMPONENT_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [search]);

  const grouped = useMemo(() => {
    const map = new Map<ComponentCategory, ComponentCatalogItem[]>();
    for (const cat of ORDERED_CATEGORIES) {
      map.set(cat, []);
    }
    for (const item of filteredCatalog) {
      map.get(item.category)?.push(item);
    }
    return map;
  }, [filteredCatalog]);

  const toggleCategory = (cat: ComponentCategory) => {
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleDragStart = (event: React.DragEvent, item: ComponentCatalogItem) => {
    event.dataTransfer.setData('application/mevo-node', item.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside
      aria-label="Strategy Templates and Building Blocks"
      className="w-72 shrink-0 bg-white border-r border-[#E5DFF0] flex flex-col h-full overflow-hidden"
    >
      {/* Strategy Templates Section */}
      <div className="p-3 border-b border-[#E5DFF0] bg-[#FAF8FD]">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display text-xs font-semibold text-[#251A30] tracking-tight">
            Strategy Templates
          </h2>
          <span className="text-[11px] font-mono text-[#655975]">{STRATEGY_TEMPLATES.length} ready</span>
        </div>

        <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
          {STRATEGY_TEMPLATES.map((tpl) => {
            const isActive = activeTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl)}
                className={`w-full text-left px-2.5 py-2 rounded-md border text-xs transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#F3EEFC] border-[#7350B5] text-[#251A30]'
                    : 'bg-white border-[#EAE4F3] text-[#1B1324] hover:border-[#C5B3E6] hover:bg-[#FAF8FD]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{tpl.name}</span>
                  <span className="font-mono text-[10px] text-[#7350B5] shrink-0">
                    {tpl.symbol} · {tpl.timeframe}
                  </span>
                </div>
                <p className="text-[11px] text-[#655975] truncate mt-0.5">{tpl.category}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Building Blocks Search */}
      <div className="p-3 border-b border-[#E5DFF0]">
        <h2 className="font-display text-xs font-semibold text-[#251A30] mb-2">
          Building Blocks Library
        </h2>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#655975] absolute left-2.5 top-2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter indicators, ML, risk..."
            aria-label="Filter building blocks"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-[#E5DFF0] bg-[#F7F5FA] text-xs text-[#1B1324] placeholder:text-[#8A7D9B] focus:outline-none focus:border-[#7350B5]"
          />
        </div>
      </div>

      {/* Categorized Building Blocks */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {ORDERED_CATEGORIES.map((cat) => {
          const items = grouped.get(cat) ?? [];
          if (items.length === 0) return null;
          const isOpen = search.trim().length > 0 || expanded[cat];

          return (
            <div key={cat} className="border border-transparent">
              <button
                type="button"
                onClick={() => toggleCategory(cat)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-[#F7F5FA] text-xs font-semibold text-[#251A30] cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#7350B5]" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#655975]" />
                  )}
                  <span>{CATEGORY_LABELS[cat]}</span>
                </span>
                <span className="font-mono text-[11px] text-[#655975]">{items.length}</span>
              </button>

              {isOpen && (
                <div className="mt-0.5 pl-2 space-y-1">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item)}
                      className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded border border-[#EFEBF7] bg-white hover:border-[#A985E6] hover:bg-[#FAF8FD] transition-colors cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-semibold text-[#7350B5]">
                            {item.shortCode}
                          </span>
                          <span className="text-xs font-medium text-[#1B1324] truncate">
                            {item.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#655975] truncate">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddComponent(item)}
                        aria-label={`Add ${item.name} to canvas`}
                        title={`Add ${item.name}`}
                        className="p-1 rounded border border-[#E5DFF0] text-[#7350B5] hover:bg-[#7350B5] hover:text-white shrink-0 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
