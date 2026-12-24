"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CMSContentStatus,
  UserRole,
  type IFAQItem,
  type IHeroSection,
  type ILeadershipProfile,
  type ISiteSettings,
  type IStatisticItem,
  type ITestimonial,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog, type Confirmation } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { RecordForm, text, type FormField, type FormValues } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { Tabs } from '../../../components/ui/Tabs';
import { apiClient } from '../../../lib/api-client';

type ListKind = 'faqs' | 'leadership' | 'testimonials' | 'statistics';
type Tab = 'welcome' | 'contact' | ListKind;
type Item = IFAQItem | ILeadershipProfile | ITestimonial | IStatisticItem;

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal';
const idOf = (item: Item) => item._id ?? item.id ?? '';
const ORDER: FormField = { name: 'sortOrder', label: 'Position', type: 'number', min: 0, half: true, hint: 'Lower numbers come first.' };
const VISIBLE: FormField = { name: 'visible', label: 'Show on the website', type: 'checkbox' };

interface ListConfig {
  one: string;
  empty: string;
  intro: string;
  fields: FormField[];
  heading: (item: Item) => string;
  detail: (item: Item) => string;
  values: (item?: Item) => FormValues;
  body: (values: FormValues) => Record<string, unknown>;
}

const SOURCES = [
  { value: 'none', label: 'The number I type' },
  { value: 'students', label: 'Active students' },
  { value: 'courses', label: 'Published courses' },
  { value: 'certificates', label: 'Issued certificates' },
];

const LISTS: Record<ListKind, ListConfig> = {
  faqs: {
    one: 'question',
    empty: 'No questions yet',
    intro: 'Answers to what people ask most, at the bottom of the home page.',
    fields: [
      { name: 'question', label: 'Question', required: true, maxLength: 300 },
      { name: 'answer', label: 'Answer', type: 'textarea', rows: 5, required: true, maxLength: 2000 },
      { name: 'category', label: 'Topic', required: true, half: true, maxLength: 100 },
    ],
    heading: (item) => (item as IFAQItem).question,
    detail: (item) => (item as IFAQItem).answer,
    values: (item) => {
      const faq = item as IFAQItem | undefined;
      return { question: faq?.question ?? '', answer: faq?.answer ?? '', category: faq?.category ?? 'Admission' };
    },
    body: (values) => ({ question: text(values.question), answer: text(values.answer), category: text(values.category) }),
  },
  leadership: {
    one: 'team member',
    empty: 'No team members yet',
    intro: 'The people who run the academy. Ask them before you publish their details.',
    fields: [
      { name: 'name', label: 'Name', required: true, half: true, maxLength: 150 },
      { name: 'designation', label: 'Position', required: true, half: true, maxLength: 150 },
      { name: 'biography', label: 'About them', type: 'textarea', rows: 5, required: true, maxLength: 2000 },
      { name: 'photoUrl', label: 'Photo address', type: 'url', hint: 'A link that starts with https://' },
    ],
    heading: (item) => (item as ILeadershipProfile).name,
    detail: (item) => (item as ILeadershipProfile).designation,
    values: (item) => {
      const person = item as ILeadershipProfile | undefined;
      return { name: person?.name ?? '', designation: person?.designation ?? '', biography: person?.biography ?? '', photoUrl: person?.photoUrl ?? '' };
    },
    body: (values) => ({ name: text(values.name), designation: text(values.designation), biography: text(values.biography), photoUrl: text(values.photoUrl) }),
  },
  testimonials: {
    one: 'student quote',
    empty: 'No student quotes yet',
    intro: 'Only add words a real student wrote and agreed to share.',
    fields: [
      { name: 'quote', label: 'What they said', type: 'textarea', rows: 5, required: true, maxLength: 1500 },
      { name: 'name', label: 'Name', required: true, half: true, maxLength: 150 },
      { name: 'role', label: 'Course or batch', required: true, half: true, maxLength: 150 },
    ],
    heading: (item) => (item as ITestimonial).name,
    detail: (item) => (item as ITestimonial).quote,
    values: (item) => {
      const quote = item as ITestimonial | undefined;
      return { quote: quote?.quote ?? '', name: quote?.name ?? '', role: quote?.role ?? '' };
    },
    body: (values) => ({ quote: text(values.quote), name: text(values.name), role: text(values.role) }),
  },
  statistics: {
    one: 'figure',
    empty: 'No figures yet',
    intro: 'Numbers on the home page. Figures counted by the system stay correct by themselves.',
    fields: [
      { name: 'label', label: 'What it counts', required: true, maxLength: 100 },
      { name: 'dynamicSource', label: 'Number comes from', type: 'select', required: true, half: true, options: SOURCES },
      { name: 'value', label: 'Number to show', half: true, maxLength: 50, hint: 'Used when you type the number yourself.' },
    ],
    heading: (item) => (item as IStatisticItem).label,
    detail: (item) => {
      const figure = item as IStatisticItem;
      return figure.isDynamic ? `Counted: ${SOURCES.find((source) => source.value === figure.dynamicSource)?.label ?? ''}` : figure.value;
    },
    values: (item) => {
      const figure = item as IStatisticItem | undefined;
      return { label: figure?.label ?? '', dynamicSource: figure?.isDynamic ? (figure.dynamicSource ?? 'none') : 'none', value: figure?.value ?? '' };
    },
    body: (values) => {
      const counted = values.dynamicSource !== 'none';
      if (!counted && !text(values.value)) throw new Error('Type the number to show.');
      return { label: text(values.label), isDynamic: counted, dynamicSource: values.dynamicSource, value: text(values.value) || '0' };
    },
  },
};

type Texts = Record<string, string>;

/** A page of plain text fields that is saved as a whole */
function TextForm({ fields, initial, onSave }: {
  fields: Array<{ name: string; label: string; hint?: string; rows?: number; type?: string; half?: boolean; required?: boolean; maxLength?: number }>;
  initial: Texts;
  onSave: (values: Texts) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()])));
    setSaving(false);
  };
  return (
    <form onSubmit={save} className="grid max-w-3xl gap-5 sm:grid-cols-2">
      {fields.map((item) => {
        const shared = {
          required: item.required,
          maxLength: item.maxLength,
          value: values[item.name] ?? '',
          onChange: (event: { target: { value: string } }) => setValues((current) => ({ ...current, [item.name]: event.target.value })),
          className: field,
        };
        return (
          <label key={item.name} className={`block text-sm font-medium ${item.half ? '' : 'sm:col-span-2'}`}>
            {item.label}
            {!item.required && <span className="font-normal text-ink-3"> (optional)</span>}
            {item.rows ? <textarea rows={item.rows} {...shared} /> : <input type={item.type ?? 'text'} {...shared} />}
            {item.hint && <span className="mt-1 block text-xs font-normal text-ink-3">{item.hint}</span>}
          </label>
        );
      })}
      <div className="sm:col-span-2">
        <button type="submit" disabled={saving} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">Save changes</button>
      </div>
    </form>
  );
}

function WebsiteEditor() {
  const [tab, setTab] = useState<Tab>('welcome');
  const [hero, setHero] = useState<IHeroSection | null>(null);
  const [site, setSite] = useState<ISiteSettings | null>(null);
  const [lists, setLists] = useState<Record<ListKind, Item[]> | null>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<{ kind: ListKind; item?: Item } | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const loadLists = useCallback(async () => {
    const kinds = Object.keys(LISTS) as ListKind[];
    const results = await Promise.all(kinds.map((kind) => apiClient.get<Item[]>(`/cms/${kind}`)));
    return Object.fromEntries(kinds.map((kind, index) => [kind, results[index] ?? []])) as Record<ListKind, Item[]>;
  }, []);
  useEffect(() => {
    let active = true;
    Promise.all([apiClient.get<IHeroSection>('/cms/hero'), apiClient.get<ISiteSettings>('/cms/settings'), loadLists()])
      .then(([heroData, siteData, listData]) => {
        if (!active) return;
        setHero(heroData);
        setSite(siteData);
        setLists(listData);
      })
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }));
    return () => {
      active = false;
    };
  }, [loadLists]);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      setNotice({ type: 'success', text: 'Saved. The website shows the change now.' });
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    }
    window.scrollTo({ top: 0 });
  };

  if (!lists || !hero || !site) {
    return (
      <>
        <PageHeading title="Website" />
        {notice ? <Notice type={notice.type}>{notice.text}</Notice> : <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>}
      </>
    );
  }
  const config = tab === 'welcome' || tab === 'contact' ? null : LISTS[tab];
  const kind = tab as ListKind;

  return (
    <>
      <PageHeading title="Website" description="The text here is shown in English. Bangla and Arabic visitors see the built-in welcome text.">
        <Link href="/" className="rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised">View the website</Link>
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <Tabs<Tab>
        label="Part of the website"
        active={tab}
        onChange={(next) => {
          setTab(next);
          setNotice(null);
        }}
        tabs={[
          { id: 'welcome', name: 'Welcome' },
          { id: 'contact', name: 'Contact and footer' },
          { id: 'faqs', name: 'Questions', count: lists.faqs.length },
          { id: 'leadership', name: 'Team', count: lists.leadership.length },
          { id: 'testimonials', name: 'Student quotes', count: lists.testimonials.length },
          { id: 'statistics', name: 'Figures', count: lists.statistics.length },
        ]}
      />
      {tab === 'welcome' && (
        <TextForm
          key="welcome"
          fields={[
            { name: 'title', label: 'Headline', required: true, maxLength: 200 },
            { name: 'description', label: 'Text below', rows: 4, maxLength: 1000 },
            { name: 'primaryCtaText', label: 'First button', half: true, maxLength: 50 },
            { name: 'primaryCtaLink', label: 'First button opens', half: true, hint: 'A page such as /admissions/apply' },
            { name: 'secondaryCtaText', label: 'Second button', half: true, maxLength: 50 },
            { name: 'secondaryCtaLink', label: 'Second button opens', half: true, hint: 'A page such as /courses' },
          ]}
          initial={{
            title: [hero.title, hero.highlightedTitle].filter(Boolean).join(' '),
            description: hero.description ?? '',
            primaryCtaText: hero.primaryCtaText ?? '',
            primaryCtaLink: hero.primaryCtaLink ?? '',
            secondaryCtaText: hero.secondaryCtaText ?? '',
            secondaryCtaLink: hero.secondaryCtaLink ?? '',
          }}
          onSave={(values) => run(async () => setHero(await apiClient.patch<IHeroSection>('/cms/hero', { ...values, highlightedTitle: '' })))}
        />
      )}
      {tab === 'contact' && (
        <TextForm
          key="contact"
          fields={[
            { name: 'aboutText', label: 'About the academy', rows: 4, maxLength: 2000 },
            { name: 'contactEmail', label: 'Email', type: 'email', half: true },
            { name: 'contactPhone', label: 'Phone', type: 'tel', half: true, maxLength: 50 },
            { name: 'address', label: 'Address', maxLength: 300 },
            { name: 'workingHours', label: 'Office hours', half: true, maxLength: 100 },
            { name: 'copyrightText', label: 'Copyright line', half: true, maxLength: 200 },
            { name: 'facebook', label: 'Facebook page', type: 'url', half: true },
            { name: 'youtube', label: 'YouTube channel', type: 'url', half: true },
            { name: 'instagram', label: 'Instagram', type: 'url', half: true },
            { name: 'linkedin', label: 'LinkedIn', type: 'url', half: true },
          ]}
          initial={{
            aboutText: site.aboutText ?? '',
            contactEmail: site.contactEmail ?? '',
            contactPhone: site.contactPhone ?? '',
            address: site.address ?? '',
            workingHours: site.workingHours ?? '',
            copyrightText: site.copyrightText ?? '',
            facebook: site.socialLinks?.facebook ?? '',
            youtube: site.socialLinks?.youtube ?? '',
            instagram: site.socialLinks?.instagram ?? '',
            linkedin: site.socialLinks?.linkedin ?? '',
          }}
          onSave={({ facebook, youtube, instagram, linkedin, ...values }) =>
            run(async () =>
              setSite(
                await apiClient.patch<ISiteSettings>('/cms/settings', {
                  ...values,
                  socialLinks: { ...site.socialLinks, facebook, youtube, instagram, linkedin },
                }),
              ),
            )
          }
        />
      )}
      {config && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">{config.intro}</p>
            <button type="button" onClick={() => setEditing({ kind })} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">Add {config.one}</button>
          </div>
          {lists[kind].length === 0 ? (
            <EmptyState title={config.empty} />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {lists[kind].map((item) => (
                <li key={idOf(item)} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span dir="auto" className="font-semibold">{config.heading(item)}</span>
                      {item.status !== CMSContentStatus.PUBLISHED && <Status value={item.status} text="Hidden" />}
                    </p>
                    <p dir="auto" className="line-clamp-2 text-sm text-ink-2">{config.detail(item)}</p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setEditing({ kind, item })} aria-label={`Edit ${config.heading(item)}`} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised">Edit</button>
                    <button
                      type="button"
                      aria-label={`Delete ${config.heading(item)}`}
                      onClick={() =>
                        setConfirmation({
                          title: `Delete this ${config.one}?`,
                          body: 'It disappears from the website and cannot be brought back.',
                          confirmLabel: 'Delete',
                          destructive: true,
                          onConfirm: async () => {
                            await apiClient.delete(`/cms/${kind}/${idOf(item)}`);
                            setLists(await loadLists());
                            setNotice({ type: 'success', text: 'Deleted.' });
                          },
                        })
                      }
                      className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {editing && (
        <RecordForm
          title={`${editing.item ? 'Edit' : 'Add'} ${LISTS[editing.kind].one}`}
          fields={[...LISTS[editing.kind].fields, ORDER, VISIBLE]}
          initial={{
            ...LISTS[editing.kind].values(editing.item),
            sortOrder: String(editing.item?.sortOrder ?? lists[editing.kind].length),
            visible: !editing.item || editing.item.status === CMSContentStatus.PUBLISHED,
          }}
          submitLabel="Save"
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const body = {
              ...LISTS[editing.kind].body(values),
              sortOrder: Number(values.sortOrder) || 0,
              status: values.visible ? CMSContentStatus.PUBLISHED : CMSContentStatus.DRAFT,
            };
            if (editing.item) await apiClient.patch(`/cms/${editing.kind}/${idOf(editing.item)}`, body);
            else await apiClient.post(`/cms/${editing.kind}`, body);
            setLists(await loadLists());
            setEditing(null);
            setNotice({ type: 'success', text: 'Saved.' });
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}

export default function AdminWebsitePage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <WebsiteEditor />
    </Page>
  );
}
