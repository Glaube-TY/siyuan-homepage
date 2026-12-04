import { z } from "zod";
import { applyFixedAssetMutation, FIXED_ASSETS_MUTATION_RPC } from "@/components/utils/widgetBlock/widget/fixedAssets/fixedAssetsData";

const assetInput = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1),
  category: z.string().optional(),
  icon: z.string().optional(),
  purchasePrice: z.number().nonnegative(),
  extraCost: z.number().nonnegative().optional(),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  retireDate: z.string().optional(),
  warrantyDate: z.string().optional(),
  expectedDays: z.number().nonnegative().optional(),
  costMode: z.enum(["elapsed", "expectedLife", "retireDate"]).optional(),
  note: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  archived: z.boolean().optional(),
}).strict();

const mutationRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), asset: assetInput, expectedUpdatedAt: z.string().optional() }).strict(),
  z.object({ action: z.literal("archive"), assetId: z.string().min(1), expectedUpdatedAt: z.string().optional() }).strict(),
]);

export async function registerFixedAssetsKernelRpc(
  rpc: { bind(name: string, handler: (payload: unknown) => Promise<unknown>): Promise<void> },
): Promise<void> {
  await rpc.bind(FIXED_ASSETS_MUTATION_RPC, async (payload) => {
    const request = mutationRequest.safeParse(payload);
    if (!request.success) return { ok: false, message: "固定资产写入参数无效。" };
    try {
      return { ok: true, ...await applyFixedAssetMutation(request.data) };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "固定资产保存失败。" };
    }
  });
}
