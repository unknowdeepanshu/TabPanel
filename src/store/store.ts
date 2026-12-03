import { configureStore } from "@reduxjs/toolkit";
import iframDarkModeReducer from "./iframeDarkmode/darkmodeSlice";
import settingReducer from "./setting/settingSlice";
import workspaceReducer from "./workspace/workspaceSlice";

export const store = configureStore({
  reducer: {
    mode: iframDarkModeReducer,
    setting: settingReducer,
    workspace: workspaceReducer,
  },
});

// Infer the `RootState` and `AppDispatch` types from the store itself
export type RootState = ReturnType<typeof store.getState>;
// Inferred type: {posts: PostsState, comments: CommentsState, users: UsersState}
export type AppDispatch = typeof store.dispatch;
