"use client";

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { UserRole } from '@eta/types';
import { useI18n } from '../../i18n';
import { Dialog } from './Dialog';
import { Notice } from './Notice';
import { PersonPicker, type Person } from './PersonPicker';

export type FormValues = Record<string, string | boolean | Person[]>;

interface Option {
  value: string;
  label: string;
}

export interface FormField {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'date' | 'datetime-local' | 'url' | 'email' | 'select' | 'checkbox' | 'person' | 'people';
  required?: boolean;
  hint?: string;
  /** Takes half the row on wide screens */
  half?: boolean;
  options?: Option[] | ((values: FormValues) => Option[]);
  /** Text of the empty choice in an optional select */
  emptyLabel?: string;
  role?: UserRole;
  min?: number;
  max?: number;
  step?: string;
  maxLength?: number;
  minLength?: number;
  /** Height of a textarea */
  rows?: number;
  /** Fields to clear when this one changes, such as the batch after the course */
  resets?: string[];
}

interface RecordFormProps {
  title: string;
  intro?: ReactNode;
  fields: FormField[];
  initial: FormValues;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<void>;
  onClose: () => void;
}

const control =
  'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal text-ink';

export const text = (value: FormValues[string]) => (typeof value === 'string' ? value.trim() : '');
export const optional = (value: FormValues[string]) => text(value) || undefined;
export const people = (value: FormValues[string]) =>
  Array.isArray(value) ? value.map((person) => person._id) : [];
/** A date input's value in local time, `days` from today */
export const dateFromToday = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateInput(date);
};
export const toDateInput = (value: string | Date) => {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** A datetime-local input's value in local time */
export const toTimeInput = (value: string | Date) => {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${toDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A dialog that asks for the listed fields and stays open with the reason if saving fails. */
export function RecordForm({ title, intro, fields, initial, submitLabel, onSubmit, onClose }: RecordFormProps) {
  const [values, setValues] = useState<FormValues>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefix = useId();
  const { t } = useI18n();

  const change = (field: FormField, value: FormValues[string]) =>
    setValues((current) => ({
      ...current,
      ...Object.fromEntries((field.resets ?? []).map((name) => [name, ''])),
      [field.name]: value,
    }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const missing = fields.find(
      (field) =>
        field.required &&
        (field.type === 'person' || field.type === 'people') &&
        people(values[field.name]).length === 0,
    );
    if (missing) {
      setError(`Choose a person for "${missing.label}".`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('site.didNotWork'));
      setSaving(false);
    }
  };

  return (
    <Dialog title={title} onClose={onClose} wide={fields.length > 4}>
      <form onSubmit={submit} className="space-y-5">
        {intro && <div className="text-sm text-ink-2">{intro}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const id = `${prefix}-${field.name}`;
            const value = values[field.name];
            const shared = {
              id,
              required: field.required,
              'aria-describedby': field.hint ? `${id}-hint` : undefined,
              className: control,
            };
            const string = typeof value === 'string' ? value : '';
            const options = typeof field.options === 'function' ? field.options(values) : field.options;
            return (
              <div key={field.name} className={field.half ? '' : 'sm:col-span-2'}>
                {field.type === 'checkbox' ? (
                  <label className="flex items-center gap-2.5 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={value === true}
                      onChange={(event) => change(field, event.target.checked)}
                      className="h-4 w-4 accent-(--brand)"
                    />
                    {field.label}
                  </label>
                ) : (
                  <>
                    <label htmlFor={id} className="block text-sm font-medium">
                      {field.label}
                      {!field.required && <span className="font-normal text-ink-3"> ({t('site.optionalWord')})</span>}
                    </label>
                    {field.type === 'person' || field.type === 'people' ? (
                      <div className="mt-1">
                        <PersonPicker
                          id={id}
                          role={field.role}
                          multiple={field.type === 'people'}
                          value={Array.isArray(value) ? value : []}
                          onChange={(next) => change(field, next)}
                        />
                      </div>
                    ) : field.type === 'textarea' ? (
                      <textarea
                        {...shared}
                        rows={field.rows ?? 3}
                        minLength={field.minLength}
                        maxLength={field.maxLength}
                        value={string}
                        onChange={(event) => change(field, event.target.value)}
                      />
                    ) : field.type === 'select' ? (
                      <select {...shared} value={string} onChange={(event) => change(field, event.target.value)}>
                        {(!field.required || !options?.some((option) => option.value === string)) && (
                          <option value="">{field.emptyLabel ?? t('site.choose')}</option>
                        )}
                        {options?.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        {...shared}
                        type={field.type ?? 'text'}
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        minLength={field.minLength}
                        maxLength={field.maxLength}
                        value={string}
                        onChange={(event) => change(field, event.target.value)}
                      />
                    )}
                  </>
                )}
                {field.hint && <p id={`${id}-hint`} className="mt-1 text-xs text-ink-3">{field.hint}</p>}
              </div>
            );
          })}
        </div>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised"
          >
            {t('site.cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50"
          >
            {saving ? t('site.saving') : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
