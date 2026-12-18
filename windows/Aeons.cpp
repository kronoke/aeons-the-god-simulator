// Offline Win32 host. The complete game is embedded as resource 100.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <dwmapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <commdlg.h>
#include <wrl.h>
#include "WebView2.h"
#include <algorithm>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>
#pragma comment(lib,"user32.lib")
#pragma comment(lib,"gdi32.lib")
#pragma comment(lib,"ole32.lib")
#pragma comment(lib,"oleaut32.lib")
#pragma comment(lib,"shell32.lib")
#pragma comment(lib,"shlwapi.lib")
#pragma comment(lib,"dwmapi.lib")
#pragma comment(lib,"advapi32.lib")
#pragma comment(lib,"comdlg32.lib")
#pragma comment(lib,"version.lib")
#pragma comment(lib,"userenv.lib")

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;
namespace fs=std::filesystem;
static HWND windowHandle=nullptr;
static ComPtr<ICoreWebView2Controller> controller;
static ComPtr<ICoreWebView2> web;
static ComPtr<ICoreWebView2Environment> environment;
static bool fullscreen=false,closing=false,started=false;
static WINDOWPLACEMENT placement={sizeof(WINDOWPLACEMENT)};
static fs::path profile,savePath;
static const wchar_t* const appUrl=L"https://aeons.local/index.html";
static const UINT flipMessage=WM_APP+4, finishMessage=WM_APP+5, saveDialogMessage=WM_APP+6;
static std::wstring pendingFile;

static std::string utf8(const std::wstring& str) {
  if(str.empty())return {};
  const int size=WideCharToMultiByte(CP_UTF8,0,str.data(),(int)str.size(),nullptr,0,nullptr,nullptr);
  std::string result(size,' ');
  WideCharToMultiByte(CP_UTF8,0,str.data(),(int)str.size(),result.data(),size,nullptr,nullptr);
  return result;
}
static std::wstring utf16(const std::string& str) {
  if(str.empty())return {};
  const int size=MultiByteToWideChar(CP_UTF8,0,str.data(),(int)str.size(),nullptr,0);
  std::wstring result(size,L' ');
  MultiByteToWideChar(CP_UTF8,0,str.data(),(int)str.size(),result.data(),size);
  return result;
}
static bool writeFile(const fs::path& path,const std::wstring& data) {
  if(data.size()>8000000||data.size()<10||data.front()!=L'{'||data.back()!=L'}')return false;
  std::ofstream output(path,std::ios::binary|std::ios::trunc);
  if(!output)return false;
  const auto content=utf8(data);
  output.write(content.data(),content.size());
  output.close();
  return !output.fail();
}
static bool save(const std::wstring& data) {
  const auto temp=profile/L"Autosave.pending";
  if(!writeFile(temp,data))return false;
  return MoveFileExW(temp.c_str(),savePath.c_str(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)!=0;
}
static std::wstring recover() {
  // Quote every code unit. Save data is a string, never executable script.
  std::error_code ec;
  auto sz=fs::file_size(savePath,ec);
  if(ec||sz<10||sz>8000000)return {};
  std::ifstream input(savePath,std::ios::binary);
  std::string str((std::istreambuf_iterator<char>(input)),{});
  auto contents=utf16(str);
  std::wstring js=L"globalThis.aeonsRecovery=\"";
  static const wchar_t digits[]=L"0123456789abcdef";
  for(wchar_t c:contents){
    if(c>=32&&c<=126&&c!=L'"'&&c!=L'\\'&&c!=L'<')js+=c;
    else{
      js+=L"\\u";for(int j=12;j>=0;j-=4)js+=digits[(c>>j)&15];
    }
  }
  return js+L"\";";
}
// A closed timeline is scoped to this game's profile. The message contains
// a fixed-size playthrough ID, never a command, account name, or filename.
static bool validRun(const std::string& id) {
  return id.size()==32&&id.find_first_not_of("0123456789abcdef")==std::string::npos;
}
static std::wstring closedRuns() {
  std::ifstream input(profile/L"ClosedUniverses.txt");
  std::string id;
  std::wstring js=L"globalThis.aeonsClosed=[";
  while(std::getline(input,id))if(validRun(id))js+=L"\""+utf16(id)+L"\",";
  std::error_code ec;
  const bool milestone=fs::exists(profile/L"UniversalNetwork",ec);
  return js+(milestone?L"];globalThis.aeonsVeteran=true;":L"];");
}
static void exportSave() {
  wchar_t file[32768]=L"Aeons.aeons";
  OPENFILENAMEW dlg{};
  dlg.lStructSize=sizeof(dlg);dlg.hwndOwner=windowHandle;
  dlg.lpstrFilter=L"Aeons universe (*.aeons)\0*.aeons\0\0";dlg.lpstrDefExt=L"aeons";
  dlg.lpstrFile=file;dlg.nMaxFile=32768;
  dlg.lpstrTitle=L"Export your Aeons universe";
  dlg.Flags=OFN_OVERWRITEPROMPT|OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR;
  if(GetSaveFileNameW(&dlg)&&web){
    web->PostWebMessageAsString(writeFile(fs::path(file),pendingFile)?L"exported":L"saveError");
  }
  pendingFile.clear();
}
static void fail(const wchar_t* message) {
#ifdef AEONS_VALIDATE
  std::ofstream f(profile/L"error.txt");f<<utf8(message);
#else
  MessageBoxW(windowHandle,message,L"Aeons: The God Simulator",MB_OK|MB_ICONERROR);
#endif
  PostMessageW(windowHandle,finishMessage,1,0);
}
static void resize() {
  if(!controller)return;
  RECT bounds{};GetClientRect(windowHandle,&bounds);
  controller->put_Bounds(bounds);
}
static void flip() {
  if(!fullscreen) {
    GetWindowPlacement(windowHandle,&placement);
    MONITORINFO data={sizeof(data)};
    GetMonitorInfoW(MonitorFromWindow(windowHandle,MONITOR_DEFAULTTONEAREST),&data);
    SetWindowLongPtrW(windowHandle,GWL_STYLE,WS_POPUP|WS_VISIBLE);
    const auto r=data.rcMonitor;
    SetWindowPos(windowHandle,HWND_TOP,r.left,r.top,r.right-r.left,r.bottom-r.top,SWP_FRAMECHANGED|SWP_NOOWNERZORDER);
  }else{
    SetWindowLongPtrW(windowHandle,GWL_STYLE,WS_OVERLAPPEDWINDOW|WS_VISIBLE);
    SetWindowPlacement(windowHandle,&placement);
    SetWindowPos(windowHandle,nullptr,0,0,0,0,SWP_NOZORDER|SWP_NOSIZE|SWP_NOMOVE|SWP_FRAMECHANGED|SWP_NOOWNERZORDER);
  }
  fullscreen=!fullscreen;
  if(web)web->PostWebMessageAsString(fullscreen?L"fullscreen":L"windowed");
}
static void onMessage(const std::wstring& msg) {
  if(msg==L"ready"){
    started=true;
#ifdef AEONS_VALIDATE
    SetTimer(windowHandle,2,1350,nullptr);
#endif
  }
  if(msg==L"milestone") {
    std::ofstream f(profile/L"UniversalNetwork");
    if(f)f<<"Aeons";
    return;
  }
  if(msg.rfind(L"finishRun:",0)==0&&started&&!closing) {
    const auto id=utf8(msg.substr(10));
    if(!validRun(id))return;
    // The sealed autosave was sent first on the same WebView message queue.
    // The journal also covers earlier exports imported into this profile.
    std::ofstream file(profile/L"ClosedUniverses.txt",std::ios::app);
    if(file)file<<id<<"\n";
    file.close();
    closing=true;
    PostMessageW(windowHandle,finishMessage,0,0);
    return;
  }
  if(msg==L"fullscreen")PostMessageW(windowHandle,flipMessage,0,0);
  if(msg==L"saved"&&closing)PostMessageW(windowHandle,finishMessage,0,0);
  if(msg.rfind(L"save:",0)==0&&!save(msg.substr(5)))web->PostWebMessageAsString(L"saveError");
  if(msg.rfind(L"export:",0)==0&&pendingFile.empty()) {
    pendingFile=msg.substr(7);
    PostMessageW(windowHandle,saveDialogMessage,0,0);
  }
}
static void navigate() {
  if(!web)return;
  if(FAILED(web->Navigate(appUrl)))fail(L"Could not open the bundled game.");
}
static HRESULT makeController(HRESULT hr,ICoreWebView2Controller* value) {
  if(FAILED(hr)||!value){fail(L"Could not create the 3D view. Check Microsoft Edge WebView2 Runtime.");return S_OK;}
  controller=value;
  controller->get_CoreWebView2(&web);
  if(!web){fail(L"Could not start the graphics engine.");return S_OK;}
  ComPtr<ICoreWebView2Controller2> ctl2;
  if(SUCCEEDED(controller.As(&ctl2)))ctl2->put_DefaultBackgroundColor({255,6,11,23});
  ComPtr<ICoreWebView2Settings> settings;
  web->get_Settings(&settings);
  settings->put_IsStatusBarEnabled(FALSE);
  settings->put_AreDefaultContextMenusEnabled(FALSE);
  settings->put_IsZoomControlEnabled(FALSE);
  settings->put_AreDevToolsEnabled(FALSE);
  settings->put_IsWebMessageEnabled(TRUE);
  ComPtr<ICoreWebView2Settings3> s3;
  if(SUCCEEDED(settings.As(&s3)))s3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
  ComPtr<ICoreWebView2Settings5> s5;
  if(SUCCEEDED(settings.As(&s5)))s5->put_IsPinchZoomEnabled(FALSE);
  controller->add_AcceleratorKeyPressed(Callback<ICoreWebView2AcceleratorKeyPressedEventHandler>(
    [](ICoreWebView2Controller*,ICoreWebView2AcceleratorKeyPressedEventArgs* args)->HRESULT{
      UINT key=0;args->get_VirtualKey(&key);
      COREWEBVIEW2_KEY_EVENT_KIND kind;args->get_KeyEventKind(&kind);
      if(key==VK_F11||(key==VK_RETURN&&GetKeyState(VK_MENU)<0)){
        if(kind==COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN||kind==COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN)PostMessageW(windowHandle,flipMessage,0,0);
        args->put_Handled(TRUE);
      }
      return S_OK;
    }).Get(),nullptr);
  // Serve the embedded resource from a stable local origin. No web server,
  // network access or writable installation directory is needed.
  web->AddWebResourceRequestedFilter(L"*",COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
  web->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
    [](ICoreWebView2*,ICoreWebView2WebResourceRequestedEventArgs* args)->HRESULT{
      ComPtr<ICoreWebView2WebResourceRequest> request;
      args->get_Request(&request);
      LPWSTR url=nullptr;request->get_Uri(&url);
      bool index=url&&wcscmp(url,appUrl)==0;
      CoTaskMemFree(url);
      ComPtr<IStream> stream;
      if(index){
        HMODULE instance=GetModuleHandleW(nullptr);
        HRSRC res=FindResourceW(instance,MAKEINTRESOURCEW(100),RT_RCDATA);
        HGLOBAL loaded=LoadResource(instance,res);
        const BYTE* bytes=static_cast<const BYTE*>(LockResource(loaded));
        DWORD size=SizeofResource(instance,res);
        if(!bytes||size==0){fail(L"The embedded game could not be read.");return E_FAIL;}
        stream.Attach(SHCreateMemStream(bytes,size));
      }
      ComPtr<ICoreWebView2WebResourceResponse> response;
      const wchar_t* headers=L"Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; img-src data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; connect-src 'none'";
      HRESULT result=environment->CreateWebResourceResponse(stream.Get(),index?200:404,index?L"OK":L"Not Found",headers,&response);
      if(SUCCEEDED(result))args->put_Response(response.Get());
      return S_OK;
    }).Get(),nullptr);
  web->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
    [](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs* args)->HRESULT{
      LPWSTR url=nullptr;args->get_Uri(&url);
      if(!url||wcscmp(url,appUrl)!=0)args->put_Cancel(TRUE);
      CoTaskMemFree(url);return S_OK;
    }).Get(),nullptr);
  web->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
    [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* args)->HRESULT{args->put_Handled(TRUE);return S_OK;}).Get(),nullptr);
  web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
    [](ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs* args)->HRESULT{
      LPWSTR url=nullptr;args->get_Source(&url);
      const bool local=url&&wcscmp(url,appUrl)==0;
      CoTaskMemFree(url);
      if(!local)return S_OK;
      LPWSTR contents=nullptr;
      if(SUCCEEDED(args->TryGetWebMessageAsString(&contents))&&contents)onMessage(contents);
      CoTaskMemFree(contents);return S_OK;
    }).Get(),nullptr);
  resize();
  controller->put_IsVisible(TRUE);
#ifndef AEONS_VALIDATE
  controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
#endif
  auto js=closedRuns()+recover();
  if(!js.empty())web->AddScriptToExecuteOnDocumentCreated(js.c_str(),Callback<ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler>(
    [](HRESULT,LPCWSTR)->HRESULT{navigate();return S_OK;}).Get());
  else navigate();
  return S_OK;
}
static HRESULT makeEnv(HRESULT result,ICoreWebView2Environment* env) {
  if(FAILED(result)||!env){fail(L"The Microsoft Edge WebView2 Runtime could not start. You can also open Aeons.html in Edge or Chrome.");return S_OK;}
  environment=env;
  const HRESULT hr=env->CreateCoreWebView2Controller(windowHandle,Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(makeController).Get());
  if(FAILED(hr))fail(L"Could not create the game window.");
  return S_OK;
}
#ifdef AEONS_VALIDATE
static int phase=0;
static bool checkEnding=false, checkRelaunch=false;
static void capture() {
  if(!web)return;
  auto target=profile/(std::wstring(L"window")+std::to_wstring(phase)+L".png");
  ComPtr<IStream> str;
  auto hr=SHCreateStreamOnFileEx(target.c_str(),STGM_CREATE|STGM_WRITE|STGM_SHARE_EXCLUSIVE,FILE_ATTRIBUTE_NORMAL,TRUE,nullptr,&str);
  if(FAILED(hr)){fail(L"Could not create a test capture.");return;}
  web->CapturePreview(COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,str.Get(),Callback<ICoreWebView2CapturePreviewCompletedHandler>(
    [str](HRESULT result)->HRESULT{
      str->Commit(STGC_DEFAULT);
      if(FAILED(result)){fail(L"Could not capture the game window.");return S_OK;}
      if(phase++==0){
        if(checkEnding){
          // Advance only the dialogue. The real animation, lock, storage
          // messages and program exit are still mandatory for this test.
          web->ExecuteScript(L"for(let i=0;i<7;i++)document.querySelector('[data-tx=next]')?.click()",nullptr);
          return S_OK;
        }
        if(checkRelaunch){
          web->ExecuteScript(L"!!document.querySelector('#creation:not([hidden]) #allowOverride:checked')",
            Callback<ICoreWebView2ExecuteScriptCompletedHandler>(
              [](HRESULT hr,LPCWSTR response)->HRESULT{
                if(FAILED(hr)||!response||wcscmp(response,L"true"))fail(L"An ended run resumed or the new setting was unavailable.");
                else web->ExecuteScript(L"document.querySelector('#allowOverride').click();document.querySelector('#startGame').click()",nullptr);
                SetTimer(windowHandle,2,1600,nullptr);
                return S_OK;
              }).Get());
          return S_OK;
        }
        web->ExecuteScript(L"document.querySelector('#startGame')?.click();document.querySelector('.callout')?.click();document.querySelector('[data-visit]')?.click();document.querySelector('[data-speed=\"4\"]')?.click();",nullptr);
        SetTimer(windowHandle,2,1600,nullptr);
      }else PostMessageW(windowHandle,WM_CLOSE,0,0);
      return S_OK;
    }).Get());
}
#endif
static LRESULT CALLBACK wndProc(HWND h,UINT m,WPARAM w,LPARAM l) {
  switch(m) {
    case WM_SIZE:
      if(controller)controller->put_IsVisible(w!=SIZE_MINIMIZED);
      resize();return 0;
    case WM_SETFOCUS:if(controller)controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);return 0;
    case WM_ERASEBKGND:if(controller)return TRUE;break;
    case WM_GETMINMAXINFO:{
      MINMAXINFO* info=reinterpret_cast<MINMAXINFO*>(l);
      const UINT dpi=GetDpiForWindow(h);
      const int scale=dpi?dpi:96;
      MONITORINFO monitor{sizeof(monitor)};
      auto& size=info->ptMinTrackSize;
      size.x=MulDiv(840,scale,96);size.y=MulDiv(580,scale,96);
      if(GetMonitorInfoW(MonitorFromWindow(h,MONITOR_DEFAULTTONEAREST),&monitor)){
        size.x=std::min(size.x,monitor.rcWork.right-monitor.rcWork.left);
        size.y=std::min(size.y,monitor.rcWork.bottom-monitor.rcWork.top);
      }
      return 0;
    }
    case WM_DPICHANGED:{
      auto r=reinterpret_cast<RECT*>(l);
      SetWindowPos(h,nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);return 0;
    }
    case saveDialogMessage:exportSave();return 0;
    case flipMessage:flip();return 0;
    case WM_CLOSE:
      if(!closing&&web&&started){
        closing=true;
        SetTimer(h,1,1800,nullptr);
        web->PostWebMessageAsString(L"save");
        return 0;
      }
      DestroyWindow(h);return 0;
    case finishMessage:DestroyWindow(h);return 0;
    case WM_TIMER:
      if(w==1){DestroyWindow(h);return 0;}
#ifdef AEONS_VALIDATE
      if(w==2){KillTimer(h,2);capture();return 0;}
      if(w==3){fail(L"Timed out while starting WebView2.");return 0;}
#endif
      break;
    case WM_DESTROY:
      if(controller)controller->Close();
      web.Reset();controller.Reset();environment.Reset();
      PostQuitMessage(0);return 0;
  }
  return DefWindowProcW(h,m,w,l);
}
int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR arguments,int show) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* cn=L"AeonsUniverseWindow";
#ifndef AEONS_VALIDATE
  HWND existing=FindWindowW(cn,nullptr);
  if(existing){if(IsIconic(existing))ShowWindow(existing,SW_RESTORE);SetForegroundWindow(existing);return 0;}
#endif
  if(FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED)))return 2;
#ifdef AEONS_VALIDATE
  checkEnding=arguments&&wcscmp(arguments,L"--ending")==0;
  checkRelaunch=arguments&&wcscmp(arguments,L"--relaunch")==0;
  profile=fs::current_path()/L"preview"/L"WinTest";
#else
  PWSTR localPath=nullptr;
  if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,0,nullptr,&localPath)))return 3;
  profile=fs::path(localPath)/L"Aeons";CoTaskMemFree(localPath);
#endif
  std::error_code ec;
  fs::create_directories(profile,ec);
  if(ec){fail(L"Could not open the local save folder.");return 4;}
  savePath=profile/L"Autosave.aeons";
  WNDCLASSEXW wc{sizeof(wc)};
  wc.hCursor=LoadCursorW(nullptr,IDC_ARROW);
  wc.lpfnWndProc=wndProc;wc.hInstance=instance;
  wc.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(101));
  wc.hIconSm=wc.hIcon;
  wc.hbrBackground=CreateSolidBrush(RGB(6,11,23));wc.lpszClassName=cn;
  if(!RegisterClassExW(&wc))return 5;
  RECT desktop{};
  SystemParametersInfoW(SPI_GETWORKAREA,0,&desktop,0);
  int w=std::min(1570L,desktop.right-desktop.left-50),h=std::min(965L,desktop.bottom-desktop.top-58);
#ifdef AEONS_VALIDATE
  w=1330;h=820;
#endif
  windowHandle=CreateWindowExW(0,cn,L"Aeons: The God Simulator",WS_OVERLAPPEDWINDOW,
     (desktop.right+desktop.left-w)/2,(desktop.bottom+desktop.top-h)/2,w,h,nullptr,nullptr,instance,nullptr);
  if(!windowHandle)return 6;
  const BOOL dark=TRUE;
  DwmSetWindowAttribute(windowHandle,20,&dark,sizeof(dark));
#ifdef AEONS_VALIDATE
  SetTimer(windowHandle,3,checkEnding?62000:32000,nullptr);
#else
  ShowWindow(windowHandle,show);UpdateWindow(windowHandle);
#endif
  HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,(profile/L"Runtime").c_str(),nullptr,Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(makeEnv).Get());
  if(FAILED(hr))fail(L"Microsoft Edge WebView2 Runtime was not found. Aeons.html can be opened directly in a modern browser.");
  MSG msg{};
  while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
  DeleteObject(wc.hbrBackground);CoUninitialize();return 0;
}
