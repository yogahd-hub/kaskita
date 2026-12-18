import { handle, type Env } from '../../server/app';

export const onRequest: PagesFunction<Env> = (ctx) => handle(ctx.request, ctx.env);
