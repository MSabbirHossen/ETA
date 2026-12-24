/**
 * Earlier versions filled an empty database with invented website content: people,
 * testimonials, statistics and contact details. This removes exactly those entries and
 * leaves anything an administrator wrote or changed.
 *
 *   pnpm --filter @eta/api content:clean           shows what would be removed
 *   pnpm --filter @eta/api content:clean --apply   removes it
 */
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  FAQItemModel,
  HeroSectionModel,
  LeadershipProfileModel,
  SiteSettingsModel,
  StatisticItemModel,
  TestimonialModel,
} from '../modules/cms/cms.model.js';

const apply = process.argv.includes('--apply');

await connectDatabase();

const lists = [
  {
    name: 'statistics',
    model: StatisticItemModel,
    filter: { value: { $in: ['1,250+', '45+', '3,800+', '4.9 / 5.0'] } },
  },
  {
    name: 'leadership profiles',
    model: LeadershipProfileModel,
    filter: {
      name: {
        $in: ['Prof. Tariq Al-Mansoor, Ph.D.', 'Dr. Sarah Jenkins, D.Sc.', 'Eng. Marcus Vance, M.Eng.'],
      },
    },
  },
  {
    name: 'testimonials',
    model: TestimonialModel,
    filter: {
      name: { $in: ['Amina Rahman', 'Zaid Al-Harbi', 'Elena Rostova'] },
      role: /, Class of 202[45]$/,
    },
  },
  {
    name: 'questions',
    model: FAQItemModel,
    filter: {
      question: {
        $in: [
          'What are the admissions requirements for ETA programs?',
          'Are ETA certificates and credentials digitally verifiable?',
          'Are courses delivered online, on-campus, or hybrid?',
          'What financial aid, installment plans, or scholarships are available?',
          'How do students receive academic guidance and faculty mentorship?',
        ],
      },
      updatedBy: { $exists: false },
    },
  },
  {
    name: 'homepage introduction',
    model: HeroSectionModel,
    filter: { badgeText: 'Top-Ranked Technical Academy 2026' },
  },
  {
    name: 'site settings',
    model: SiteSettingsModel,
    filter: { contactEmail: 'admissions@eta.edu', contactPhone: '+1 (555) 382-2026' },
  },
] as const;

for (const { name, model, filter } of lists) {
  const collection = model.collection;
  const count = await collection.countDocuments(filter as object);
  if (apply && count > 0) await collection.deleteMany(filter as object);
  console.log(`${name}: ${count} ${apply ? 'removed' : 'found'}`);
}
if (!apply) console.log('Nothing was changed. Add --apply to remove these entries.');

await disconnectDatabase();
