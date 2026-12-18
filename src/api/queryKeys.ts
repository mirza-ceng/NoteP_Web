/** Tüm TanStack Query anahtarlarının merkezi tanımı. */
export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  pages: {
    all: ['pages'] as const,
    myList: ['pages', 'my-list'] as const,
    attachments: (pageId: number) => ['pages', pageId, 'attachments'] as const,
  },
  groups: {
    all: ['groups'] as const,
    myGroups: ['groups', 'my-groups'] as const,
    detail: (groupId: number) => ['groups', groupId] as const,
    pages: (groupId: number) => ['groups', groupId, 'pages'] as const,
    invites: (groupId: number) => ['groups', groupId, 'invites'] as const,
  },
  chat: {
    conversations: ['chat', 'conversations'] as const,
    messages: (conversationId: number) => ['chat', 'conversations', conversationId] as const,
  },
} as const;
