"use client";

import { UserRole } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { CourseList } from '../../../components/student/CourseList';
import { useMyCourses } from '../../../components/student/useMyCourses';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useI18n } from '../../../i18n';

function MyCourses() {
  const { t } = useI18n();
  const { items, error } = useMyCourses();
  return (
    <>
      <PageHeading title={t('site.myCourses')} />
      {error && <Notice type="error">{error}</Notice>}
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : (
        !error && <CourseList items={items} />
      )}
    </>
  );
}

export default function StudentCoursesPage() {
  return (
    <Page roles={[UserRole.STUDENT]}>
      <MyCourses />
    </Page>
  );
}
