import { adminSettings } from "@/data/settings";
import { delay } from "./_mock";

export const getAdminSettings = () => delay(adminSettings, 120);
