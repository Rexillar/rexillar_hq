// Only invalidate a visible room. Clients re-read content through the normal permission checks.
export function roomEvents(model, channel, signal) {
  const encoder = new TextEncoder();
  let stop;
  const body = new ReadableStream({
    start(controller) {
      let cursor, ended = false, pending;
      const notify = data => {
        if (!ended) controller.enqueue(encoder.encode('data: ' + data + '\n\n'));
      };
      const timer = setTimeout(()=>stop('rotate'), 24000);
      stop = reason => {
        if (ended) return;
        clearTimeout(timer);
        clearTimeout(pending);
        signal?.removeEventListener('abort',abort);
        if (reason && reason !== 'cancel') notify(reason);
        ended = true;
        cursor?.close().catch(()=>{});
        if (reason !== 'cancel') controller.close();
      };
      const abort = () => stop();
      if (signal?.aborted) return abort();
      signal?.addEventListener('abort',abort,{once:true});
      try {
        cursor = model.collection.collection.watch([
          { $match:{ 'fullDocument.channel':channel } },
          { $project:{ _id:1, operationType:1 } },
        ], { fullDocument:'updateLookup', maxAwaitTimeMS:800 });
        cursor.on('error',()=>stop('fallback'));
        cursor.on('change',()=>{
          if (!pending && !ended) pending=setTimeout(()=>{pending=null;notify('refresh');},100);
        });
        notify('ready');
      } catch { stop('fallback'); }
    },
    cancel() { stop?.('cancel'); },
  });
  return new Response(body, {headers:{
    'Content-Type':'text/event-stream', 'Cache-Control':'private, no-store, no-transform',
    'X-Accel-Buffering':'no',
  }});
}
