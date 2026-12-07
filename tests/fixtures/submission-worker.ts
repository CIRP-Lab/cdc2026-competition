// Local integration entrypoint for one-shot storage failures. Wrangler production uses backend/index.ts.
import type { R2Bucket } from "@cloudflare/workers-types";
import type { WorkerEnv } from "../../backend/auth";
import worker from "../../backend/index";

const testWorker = {
  fetch(request: Request, env: WorkerEnv) {
    const bucket = env.SUBMISSIONS;
    const faults: Pick<R2Bucket, "put"> = {
      async put(key, value, options) {
        const fail = await env.DB.prepare("DELETE FROM synthetic_storage_fault WHERE id = 1 RETURNING id").first();
        if (fail) throw new Error("Synthetic R2 put failure");
        return bucket.put(key, value, options);
      },
    };
    return worker.fetch(request, {
      ...env,
      SUBMISSIONS: {
        put: faults.put, head: bucket.head.bind(bucket), get: bucket.get.bind(bucket),
        async delete(keys: string | string[]) {
          const fail = await env.DB.prepare("DELETE FROM synthetic_storage_fault WHERE id = 2 RETURNING id").first();
          if (fail) throw new Error("Synthetic R2 delete failure");
          return bucket.delete(keys);
        },
      } as R2Bucket,
    });
  },
};

export default testWorker;
