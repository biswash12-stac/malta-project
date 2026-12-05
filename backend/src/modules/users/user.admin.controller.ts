import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import type { AdminUserQuery } from "./user.schema.js";
import { getAdminUser, listAdminUsers } from "./user.service.js";

export const listAdminUsersHandler = async (req: Request, res: Response) => {
  sendSuccess(res, await listAdminUsers(req.query as unknown as AdminUserQuery));
};

export const getAdminUserHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, await getAdminUser(req.params.id));
};
