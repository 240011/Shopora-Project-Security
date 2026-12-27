import { Router, type IRouter } from "express";
import healthRouter from "../modules/health/routes";
import catalogRouter from "../modules/catalog/routes";
import authRouter from "../modules/auth/routes";
import cartRouter from "../modules/cart/routes";
import ordersRouter from "../modules/orders/routes";
import adminRouter from "../modules/admin/routes";

const router: IRouter = Router();

router.use(healthRouter);
router.use(catalogRouter);
router.use(authRouter);
router.use(cartRouter);
router.use(ordersRouter);
router.use(adminRouter);


export default router;