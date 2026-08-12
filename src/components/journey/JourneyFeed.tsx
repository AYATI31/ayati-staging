import { Clock3 } from "lucide-react";
import { TimelineCard } from "@/components/ui/confidence";

export type JourneyFeedItem = {
  detail?: string;
  id: string;
  time?: string;
  title: string;
};

function dedupeFeed(items: JourneyFeedItem[]) {
  const seen = new Set<string>();
  const rows: JourneyFeedItem[] = [];

  for (const item of items) {
    const key = `${item.title}:${item.detail ?? ""}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    rows.push(item);
  }

  return rows;
}

export function JourneyFeed({
  emptyText = "Updates appear here.",
  items,
  title = "Journey"
}: {
  emptyText?: string;
  items: JourneyFeedItem[];
  title?: string;
}) {
  const rows = dedupeFeed(items);

  return (
    <section aria-labelledby="journey-feed-heading" className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
      <div className="flex items-center gap-2">
        <Clock3 className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
        <h2 id="journey-feed-heading" className="text-lg font-medium text-ayati-ink">
          {title}
        </h2>
      </div>
      <ol className="mt-4 grid gap-2" role="list">
        {rows.length ? (
          rows.map((item, index) => (
            <TimelineCard
              current={index === rows.length - 1}
              detail={item.detail}
              done={index < rows.length - 1}
              key={item.id}
              markCurrentStep={false}
              time={item.time}
              title={item.title}
            />
          ))
        ) : (
          <li className="rounded-md bg-ayati-warm p-3 text-sm font-medium text-ayati-muted">{emptyText}</li>
        )}
      </ol>
    </section>
  );
}
