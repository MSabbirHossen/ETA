import { describe, expect, it } from 'vitest';
import {
  updateAssignmentSchema,
  updateBatchSchema,
  updateBlogPostSchema,
  updateCourseSchema,
  updateLessonSchema,
  updateMaterialSchema,
  updateModuleSchema,
  updateProgramSchema,
  updateResourceSchema,
  updateSubjectSchema,
  updateFAQSchema,
  updateFeeStructureSchema,
  updateAssessmentSchema,
  updateQuestionSchema,
  updateManualCalendarEventSchema,
  updateAnnouncementSchema,
  updateApplicationDraftSchema,
} from '@eta/validation';

describe('update schemas', () => {
  // A PATCH that changes the title must not reset status, visibility or anything else
  it.each(
    Object.entries({
      updateAssignmentSchema,
      updateBatchSchema,
      updateBlogPostSchema,
      updateCourseSchema,
      updateLessonSchema,
      updateMaterialSchema,
      updateModuleSchema,
      updateProgramSchema,
      updateResourceSchema,
      updateSubjectSchema,
      updateFAQSchema,
      updateFeeStructureSchema,
      updateAssessmentSchema,
      updateQuestionSchema,
      updateManualCalendarEventSchema,
      updateAnnouncementSchema,
      updateApplicationDraftSchema,
    }),
  )('%s adds nothing to an empty update', (_name, schema) => {
    const result = schema.safeParse({});
    if (result.success) expect(result.data).toEqual({});
  });
});
