import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  DEFAULT_AUTO_SAVE_SETTINGS,
  type AutoSaveSettings,
} from "@src/utils/autoSave";

type SettingState = {
  autoSave: AutoSaveSettings;
};

const initialState: SettingState = {
  autoSave: DEFAULT_AUTO_SAVE_SETTINGS,
};

const settingSlice = createSlice({
  name: "setting",
  initialState,
  reducers: {
    setAutoSaveSettings: (state, action: PayloadAction<AutoSaveSettings>) => {
      state.autoSave = action.payload;
    },
  },
});

export const { setAutoSaveSettings } = settingSlice.actions;
export default settingSlice.reducer;
