'use client';

import { useMemo, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import { AlertTriangle, Search, SearchX } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import {
  AUDIENCE_LABELS,
  GLOSSARY,
  GLOSSARY_ICON,
  KEY_RULES,
  Rule,
  RULE_SECTIONS,
  RuleAudience,
} from '@/features/rules/rules-content';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

type Filter = 'all' | RuleAudience;

/** Màu nhãn đối tượng (theo bảng màu vai trò: Admin xanh tím, Leader vàng, nhân viên xanh lá) */
const AUDIENCE_TONES: Record<RuleAudience, string> = {
  staff: 'bg-emerald-100 text-emerald-800',
  leader: 'bg-amber-100 text-amber-800',
  admin: 'bg-indigo-100 text-indigo-800',
  supervisor: 'bg-orange-100 text-orange-800',
};

/** Bộ lọc mặc định theo vai trò người xem */
function defaultFilter(role?: WorkspaceRole | null): Filter {
  if (role === WorkspaceRole.Admin || !role) return 'all';
  if (role === WorkspaceRole.Leader) return 'leader';
  return 'staff';
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Trang Quy định: quy tắc làm việc trong app, lọc theo vai trò + tìm kiếm */
export function RulesPage() {
  const { member } = useAuth();
  const [filter, setFilter] = useState<Filter>(() => defaultFilter(member?.role));
  const [query, setQuery] = useState('');
  const keyword = normalize(query.trim());

  const sections = useMemo(() => {
    const matches = (rule: Rule, title: string) =>
      (filter === 'all' || !rule.audience || rule.audience.includes(filter)) &&
      (!keyword || normalize(`${title} ${rule.text} ${rule.note ?? ''}`).includes(keyword));
    return RULE_SECTIONS.map((section) => ({ ...section, rules: section.rules.filter((rule) => matches(rule, section.title)) })).filter(
      (section) => section.rules.length,
    );
  }, [filter, keyword]);
  const glossary = GLOSSARY.filter((item) => !keyword || normalize(`${item.term} ${item.meaning}`).includes(keyword));

  return (
    <PageBody>
      <PageHeader
        eyebrow="Hướng dẫn"
        title="Quy định làm việc"
        description="Các quy tắc hệ thống đang áp dụng cho dự án, task, deadline và KPI. Đọc kỹ những mục đánh dấu “Quan trọng” vì chúng ảnh hưởng trực tiếp đến KPI."
      />

      {/* Lọc theo vai trò + tìm kiếm */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)} className="-mx-1 w-full min-w-0 overflow-x-auto px-1 sm:w-auto">
          <TabsList variant="line" className="w-max">
            <TabsTrigger value="all">Tất cả</TabsTrigger>
            {(Object.keys(AUDIENCE_LABELS) as RuleAudience[]).map((key) => (
              <TabsTrigger key={key} value={key}>{AUDIENCE_LABELS[key]}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <label className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm quy định… (VD: deadline, KPI)" className="pl-9" aria-label="Tìm quy định" />
        </label>
      </div>

      {/* 6 điều cần nhớ */}
      {!keyword ? (
        <section aria-labelledby="key-rules" className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 id="key-rules" className="mb-4 text-base font-extrabold tracking-tight">6 điều cần nhớ</h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {KEY_RULES.map((item, index) => (
              <li key={item.title} className="flex gap-3 rounded-xl bg-muted/50 p-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-highlight text-highlight-foreground">
                  <item.icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{index + 1}. {item.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{item.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {!sections.length && !glossary.length ? (
        <EmptyState icon={SearchX} title="Không tìm thấy quy định phù hợp" description="Thử từ khoá khác hoặc chọn “Tất cả”." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          {/* Mục lục */}
          <nav aria-label="Mục lục" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
            <p className="eyebrow mb-2 hidden lg:block">Mục lục</p>
            <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible">
              {sections.map((section) => (
                <li key={section.id} className="shrink-0">
                  <a
                    href={`#${section.id}`}
                    className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm font-medium whitespace-nowrap transition hover:border-primary/40 hover:text-primary lg:border-transparent lg:bg-transparent lg:px-2"
                  >
                    <section.icon className="size-4 shrink-0 text-muted-foreground" />
                    {section.title}
                  </a>
                </li>
              ))}
              {glossary.length ? (
                <li className="shrink-0">
                  <a href="#thuat-ngu" className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm font-medium whitespace-nowrap hover:text-primary lg:border-transparent lg:bg-transparent lg:px-2">
                    <GLOSSARY_ICON className="size-4 shrink-0 text-muted-foreground" />Thuật ngữ
                  </a>
                </li>
              ) : null}
            </ul>
          </nav>

          <div className="min-w-0 space-y-5">
            {sections.map((section) => (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-6 rounded-2xl border bg-card p-5 shadow-card">
                <header className="mb-4 flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white"><section.icon className="size-5" /></span>
                  <div>
                    <h2 id={`${section.id}-title`} className="text-lg font-extrabold tracking-tight">{section.title}</h2>
                    <p className="text-sm text-muted-foreground">{section.summary}</p>
                  </div>
                </header>
                <ul className="space-y-2.5">
                  {section.rules.map((rule) => (
                    <li
                      key={rule.text}
                      className={cn(
                        'rounded-xl border-l-4 px-3.5 py-2.5 text-sm',
                        rule.important ? 'border-l-amber-400 bg-amber-50/70' : 'border-l-border bg-muted/30',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rule.important ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 text-[11px] font-bold text-amber-950">
                            <AlertTriangle className="size-3" />Quan trọng
                          </span>
                        ) : null}
                        {(rule.audience ?? []).map((audience) => (
                          <span key={audience} className={cn('rounded-full px-2 text-[11px] font-bold', AUDIENCE_TONES[audience])}>{AUDIENCE_LABELS[audience]}</span>
                        ))}
                      </div>
                      <p className={cn('leading-relaxed', (rule.important || rule.audience?.length) && 'mt-1')}>{rule.text}</p>
                      {rule.note ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{rule.note}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {glossary.length ? (
              <section id="thuat-ngu" aria-labelledby="thuat-ngu-title" className="scroll-mt-6 rounded-2xl border bg-card p-5 shadow-card">
                <header className="mb-4 flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-highlight text-highlight-foreground"><GLOSSARY_ICON className="size-5" /></span>
                  <h2 id="thuat-ngu-title" className="text-lg font-extrabold tracking-tight">Thuật ngữ</h2>
                </header>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {glossary.map((item) => (
                    <div key={item.term} className="rounded-xl bg-muted/40 p-3">
                      <dt className="text-sm font-bold">{item.term}</dt>
                      <dd className="mt-0.5 text-sm text-muted-foreground">{item.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            <p className="text-center text-xs text-muted-foreground">Quy định áp dụng từ 25/11/2026. Có thắc mắc hoặc đề xuất thay đổi, vui lòng liên hệ Admin.</p>
          </div>
        </div>
      )}
    </PageBody>
  );
}
