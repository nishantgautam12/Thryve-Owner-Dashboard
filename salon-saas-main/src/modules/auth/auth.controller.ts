import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { toPublicUser } from "../users/user.model.js";
import { UserRepository } from "../users/user.repository.js";
import { SalonMembershipModel } from "../memberships/salon-membership.model.js";
import type { AuthService } from "./auth.service.js";

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly users = new UserRepository(),
  ) {}

  login = async (req: Request, res: Response): Promise<void> => {
    const tokens = await this.authService.login(req.body.email, req.body.password);
    res.status(200).json({ success: true, data: tokens });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const tokens = await this.authService.refresh(req.body.refreshToken);
    res.status(200).json({ success: true, data: tokens });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    await this.authService.logout(this.requireAuth(req).sessionId);
    res.status(200).json({ success: true, data: { loggedOut: true } });
  };

  logoutAll = async (req: Request, res: Response): Promise<void> => {
    await this.authService.logoutAll(this.requireAuth(req).userId);
    res.status(200).json({ success: true, data: { loggedOut: true } });
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const user = await this.users.findById(this.requireAuth(req).userId);
    if (!user) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const memberships = await SalonMembershipModel.find({ userId: user._id })
      .populate("salonId", "name slug status")
      .sort({ createdAt: 1 })
      .exec();
    res.status(200).json({ success: true, data: { user: toPublicUser(user), memberships } });
  };

  changePassword = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    await this.authService.changePassword(auth.userId, req.body.currentPassword, req.body.newPassword);
    res.status(200).json({ success: true, data: { passwordChanged: true } });
  };

  private requireAuth(req: Request) {
    if (!req.auth) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    return req.auth;
  }
}
