/** Apple's preview terms ask for both the credit and a link to the song's page. */
export function SongCredit({ storeUrl }: { storeUrl?: string }) {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2 text-[13px] text-muted">
      {storeUrl && (
        <a href={storeUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold text-chalk underline">
          Listen on Apple Music
        </a>
      )}
      <span>Preview provided courtesy of iTunes</span>
    </p>
  );
}
