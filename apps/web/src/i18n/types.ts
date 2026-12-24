import type { SiteTranslations } from './dictionaries/site';

/** Every supported language must provide all of these texts. */
export interface TranslationDictionary {
  site: SiteTranslations;
  common: {
    close: string;
    viewAll: string;
    loading: string;
    error: string;
    required: string;
  };
  nav: {
    brand: string;
    profileSettings: string;
    switchActiveRole: string;
    signOut: string;
    signIn: string;
    register: string;
    notifications: string;
    search: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    email: string;
    password: string;
    signInButton: string;
    forgotPassword: string;
    noAccount: string;
    registerHere: string;
    registerTitle: string;
    registerSubtitle: string;
    fullName: string;
    createAccountButton: string;
    alreadyHaveAccount: string;
    signInHere: string;
    forgotPasswordTitle: string;
    forgotPasswordSubtitle: string;
    sendResetEmail: string;
    backToLogin: string;
  };
  roles: {
    student: string;
    teacher: string;
    guardian: string;
    admin: string;
    superAdmin: string;
    staff: string;
    visitor: string;
  };
  status: {
    paid: string;
    refunded: string;
    overdue: string;
    present: string;
    absent: string;
    late: string;
    excused: string;
  };
  messages: {
    title: string;
    typeMessage: string;
    send: string;
    conversations: string;
    selectToChat: string;
    active: string;
    archived: string;
    newConversation: string;
    searchPlaceholder: string;
    noMatchingThreads: string;
    startConversationPrompt: string;
    reply: string;
    unread: string;
  };
  notifications: {
    empty: string;
  };
  courses: {
    allLevels: string;
    beginner: string;
    intermediate: string;
    advanced: string;
  };
  offline: {
    title: string;
  };
  pwa: {
    installPrompt: string;
    installButton: string;
    installPromptDesktop: string;
    installButtonDesktop: string;
    installPromptIos: string;
    dismiss: string;
    updateAvailable: string;
    refreshToUpdate: string;
  };
}
