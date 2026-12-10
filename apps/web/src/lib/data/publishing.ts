import {
  type MetaPlatform,
  type PublishedPost,
  PublishedPostSchema,
} from '@alias/contracts';
import { canSeeOrganisation, requireSignedIn } from './access';
import { DemoError } from './errors';
import { nextId, tick } from './records';
import { simulateWork } from './simulate-work';
import { commit, readState } from './store';

export interface PublishPostInput {
  campaignId: string;
  platform: MetaPlatform;
  content: string;
  imageUrl?: string;
  scheduledAt?: string;
}

/** Pure transition: validates input, checks campaign access, and appends a simulated Meta post. */
export function applyPublishPost(
  state: ReturnType<typeof readState>,
  input: PublishPostInput,
) {
  const persona = requireSignedIn(state);
  const campaign = state.campaigns.find((c) => c.id === input.campaignId);
  if (!campaign) {
    throw new DemoError('not_found', `Campaign not found: ${input.campaignId}`);
  }
  if (!canSeeOrganisation(persona, campaign.organisationId, state.organisations)) {
    throw new DemoError('forbidden', 'You do not have access to this campaign');
  }

  const next = tick(state);
  const isScheduled = Boolean(input.scheduledAt);
  const candidate: PublishedPost = PublishedPostSchema.parse({
    id: nextId(next, 'post'),
    campaignId: campaign.id,
    organisationId: campaign.organisationId,
    platform: input.platform,
    content: input.content,
    ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
    status: isScheduled ? 'scheduled' : 'published',
    ...(isScheduled ? { scheduledAt: input.scheduledAt } : { publishedAt: next.clock }),
  });

  return {
    state: {
      ...next,
      publishedPosts: [...next.publishedPosts, candidate],
    },
    post: candidate,
  };
}

/** Simulate publishing or scheduling a Meta post for an accessible campaign. */
export async function publishPost(input: PublishPostInput): Promise<PublishedPost> {
  await simulateWork('publishing');
  let created: PublishedPost | undefined;
  commit((state) => {
    const result = applyPublishPost(state, input);
    created = result.post;
    return result.state;
  });
  if (!created) {
    throw new DemoError('invalid_state', 'Failed to create published post');
  }
  return structuredClone(created);
}

/** List all published/scheduled Meta posts visible to the signed-in persona. */
export async function getPublishedPosts(campaignId?: string): Promise<PublishedPost[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  return structuredClone(
    state.publishedPosts.filter(
      (post) =>
        canSeeOrganisation(persona, post.organisationId, state.organisations) &&
        (!campaignId || post.campaignId === campaignId),
    ),
  );
}

/** Read a single published/scheduled Meta post by id, or null if not found. */
export async function getPublishedPost(id: string): Promise<PublishedPost | null> {
  const state = readState();
  const persona = requireSignedIn(state);
  const post = state.publishedPosts.find((p) => p.id === id);
  if (!post) return null;
  if (!canSeeOrganisation(persona, post.organisationId, state.organisations)) {
    throw new DemoError('forbidden', 'You do not have access to this post');
  }
  return structuredClone(post);
}
