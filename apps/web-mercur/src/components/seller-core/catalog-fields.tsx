'use client';

import { useEffect, useState } from 'react';

import { clientApi } from '@/lib/covie-api';

type Category = { id: string; name: string; parentId?: string };
type Definition = {
  attributeKey: string;
  name: string;
  required: boolean;
  dataType: string;
  options: { id: string; value: string }[];
};
export type Attribute = {
  attributeKey: string;
  valueText?: string;
  valueNumber?: number;
  valueBoolean?: boolean;
  optionId?: string;
};
export const field =
  'mt-1 block h-10 w-full min-w-0 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]';
export function CatalogFields({
  type,
  category,
  choose,
  initial,
  tags,
  ready
}: {
  type: string;
  category: string;
  choose: (id: string) => void;
  initial?: Attribute[];
  tags?: string[];
  ready: (b: boolean) => void;
}) {
  const [roots, setRoots] = useState<Category[]>([]);
  const [children, setChildren] = useState<Category[]>([]);
  const [current, setCurrent] = useState<Category>();
  const [defs, setDefs] = useState<Definition[]>([]);
  const [error, fail] = useState(false);
  const kind = type === 'SERVICE' ? 'SERVICE' : 'PRODUCT';
  useEffect(() => {
    const c = new AbortController();
    const signal = c.signal;
    async function init() {
      const r = await clientApi<Category[]>('/categories?type=' + kind, { signal });
      if (signal.aborted) return;
      if (!r.ok || !r.data) {
        fail(true);
        return;
      }
      setRoots(r.data);
      if (!category && r.data[0]) choose(r.data[0].id);
    }
    void init();
    return () => c.abort();
  }, [kind, category, choose]);
  useEffect(() => {
    if (!category) return;
    const c = new AbortController();
    const signal = c.signal;
    Promise.all([
      clientApi<Category & { attributes: Definition[] }>('/categories/' + category, { signal }),
      clientApi<Category[]>('/categories?parentId=' + category + '&type=' + kind, { signal })
    ]).then(([a, b]) => {
      if (signal.aborted) return;
      if (!a.data || !b.data) {
        fail(true);
        return;
      }
      setCurrent(a.data);
      setChildren(b.data);
      setDefs(a.data.attributes || []);
      fail(false);
      ready(true);
    });
    return () => c.abort();
  }, [category, kind, ready]);
  function select(id: string) {
    ready(false);
    choose(id);
  }
  return (
    <div className="space-y-4 text-[13px]">
      <label className="block">
        Danh mục *
        <select
          required
          id="cat-new-cat"
          className={field}
          value={category}
          onChange={e => select(e.target.value)}
        >
          {!roots.some(r => r.id === category) && (
            <option value={category}>{current?.id === category ? current.name : 'Chọn danh mục'}</option>
          )}
          {roots.map(r => (
            <option
              key={r.id}
              value={r.id}
            >
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">Không tải được danh mục. Vui lòng tải lại trang.</p>}
      {current?.id === category && (
        <div
          key={category}
          className="grid gap-3 sm:grid-cols-2"
        >
          {children.length > 0 && (
            <label>
              Danh mục con
              <select
                className={field}
                value=""
                onChange={e => select(e.target.value)}
              >
                <option
                  value=""
                  disabled
                >
                  Chọn nếu phù hợp
                </option>
                {children.map(r => (
                  <option
                    key={r.id}
                    value={r.id}
                  >
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {defs.map(d => {
            const k = d.attributeKey,
              matches = initial?.filter(a => a.attributeKey === k) || [],
              v = matches[0];
            const name = 'attribute:' + k;
            const multi = d.dataType === 'MULTI_SELECT';
            return (
              <label key={k}>
                {d.name}
                {d.required ? ' *' : ''}
                {d.dataType === 'BOOLEAN' ? (
                  <select
                    className={field}
                    required={d.required}
                    name={name}
                    defaultValue={String(v?.valueBoolean ?? '')}
                  >
                    <option value="">Chọn</option>
                    <option value="true">Có</option>
                    <option value="false">Không</option>
                  </select>
                ) : d.dataType.endsWith('SELECT') ? (
                  <select
                    className={multi ? field + ' min-h-28' : field}
                    multiple={multi}
                    required={d.required}
                    name={name}
                    defaultValue={multi ? matches.map(m => m.optionId || '') : v?.optionId || ''}
                  >
                    {!multi && <option value="">Chọn</option>}
                    {d.options.map(o => (
                      <option
                        key={o.id}
                        value={o.id}
                      >
                        {o.value}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={field}
                    type={d.dataType === 'NUMBER' ? 'number' : 'text'}
                    step="any"
                    required={d.required}
                    name={name}
                    defaultValue={v?.valueText ?? v?.valueNumber ?? ''}
                  />
                )}
                <input
                  type="hidden"
                  name={'kind:' + k}
                  value={d.dataType}
                />
              </label>
            );
          })}
        </div>
      )}
      <label className="block">
        Thẻ tìm kiếm
        <input
          className={field}
          name="catalogTags"
          defaultValue={tags?.join(', ')}
          placeholder="Phân cách bằng dấu phẩy"
        />
      </label>
    </div>
  );
}
export function readFields(form: HTMLFormElement) {
  const data = new FormData(form);
  const attributes: Attribute[] = [];
  for (const [name, raw] of data.entries()) {
    if (!name.startsWith('attribute:') || !String(raw).trim()) continue;
    const attributeKey = name.slice(10),
      type = data.get('kind:' + attributeKey),
      s = String(raw).trim();
    attributes.push({
      attributeKey,
      ...(type === 'NUMBER'
        ? { valueNumber: Number(s) }
        : type === 'BOOLEAN'
          ? { valueBoolean: s === 'true' }
          : type === 'TEXT'
            ? { valueText: s }
            : { optionId: s })
    });
  }
  return {
    attributes,
    tags: String(data.get('catalogTags') || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  };
}
