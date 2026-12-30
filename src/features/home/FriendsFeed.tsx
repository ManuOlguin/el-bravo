import Link from "next/link";
import { EmptyState, LinkButton, Section } from "@/src/components/ui";
import { FriendsFeedList } from "@/src/features/social/FriendsFeedList";
import type { FeedItem } from "@/src/server/social/feed";

/** "Tus amigos": lo último que entrenaron quienes seguís. */
export function FriendsFeed({
  feed,
  followingCount,
  viewer,
  viewerTz,
}: {
  feed: { items: FeedItem[]; nextCursor: string | null };
  followingCount: number;
  viewer: { id: string; name: string | null };
  viewerTz: string;
}) {
  return (
    <div id="tus-amigos" className="scroll-mt-20">
      <Section
        title="Tus amigos"
        action={
          followingCount > 0 ? (
            <Link href="/u" className="inline-flex min-h-11 items-center px-1 text-ui-sm font-semibold text-fg-muted">
              Buscar personas
            </Link>
          ) : undefined
        }
      >
        {followingCount === 0 ? (
          <EmptyState
            tone="pink"
            pose="search"
            title="Seguí a alguien"
            description="Acá ves lo que entrenan los que seguís."
            action={
              <LinkButton href="/u" variant="secondary">
                Buscar personas
              </LinkButton>
            }
          />
        ) : (
          <FriendsFeedList initialItems={feed.items} initialCursor={feed.nextCursor} viewer={viewer} viewerTz={viewerTz} />
        )}
      </Section>
    </div>
  );
}
