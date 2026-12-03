import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  DEFAULT_USER_SETTINGS,
  type UserSettings,
} from "@src/utils/autoSave";

export type SettingState = UserSettings & {
  initialized: boolean;
};

const initialState: SettingState = {
  ...DEFAULT_USER_SETTINGS,
  initialized: false,
};

const settingSlice = createSlice({
  name: "setting",
  initialState,
  reducers: {
    setUserSettings: (state, action: PayloadAction<UserSettings>) => {
      state.autoSave = action.payload.autoSave;
      state.trackBrowser = action.payload.trackBrowser;
      state.initialized = true;
    },
  },
});

export const { setUserSettings } = settingSlice.actions;
export default settingSlice.reducer;
