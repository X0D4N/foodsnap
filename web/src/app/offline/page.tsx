export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 py-10">
      <h1 className="text-2xl font-semibold">You are offline</h1>
      <p className="text-base">
        FoodSnap needs a connection to analyze photos, load your history and
        save changes. Nothing you have not saved has been sent. Reconnect and
        try again.
      </p>
      <p className="text-base text-muted">
        Photos you have already selected stay on this page until you leave it.
      </p>
    </div>
  );
}
