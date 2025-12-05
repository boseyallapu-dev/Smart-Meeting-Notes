import React, { useState, useRef, useEffect } from 'react';
import { 
  Mic, 
  Square, 
  Sparkles, 
  Clock, 
  FileText,
  RotateCcw,
  Copy,
  Check,
  Monitor,
  AlertCircle,
  X,
  MonitorUp,
  ChevronRight,
  Link as LinkIcon,
  ExternalLink,
  Download,
  Share2
} from 'lucide-react';
import { TEMPLATES } from './constants';
import { Template, ProcessingState } from './types';
import { TemplateSelector } from './components/TemplateSelector';
import { generateMeetingNotes } from './services/geminiService';
import { AudioVisualizer } from './components/AudioVisualizer';

const App: React.FC = () => {
  // State
  const [activeTemplate, setActiveTemplate] = useState<Template>(TEMPLATES[0]);
  const [state, setState] = useState<ProcessingState>({
    isRecording: false,
    isProcessing: false,
    error: null,
    duration: 0
  });
  const [notes, setNotes] = useState<string>("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [copied, setCopied] = useState(false);
  const [captureSystemAudio, setCaptureSystemAudio] = useState(false);
  const [showAudioGuide, setShowAudioGuide] = useState(false);
  const [meetingLink, setMeetingLink] = useState("");
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const notesEndRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputStreamsRef = useRef<MediaStream[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Formatting duration
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const cleanupAudioResources = () => {
    // Stop all input tracks (Mic & System)
    inputStreamsRef.current.forEach(s => {
      s.getTracks().forEach(track => track.stop());
    });
    inputStreamsRef.current = [];

    // Stop the mixed stream (if different)
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }

    if (videoStream) {
      videoStream.getTracks().forEach(track => track.stop());
      setVideoStream(null);
    }

    // Close AudioContext
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleLinkChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setMeetingLink(val);
    if (val.length > 0 && !captureSystemAudio) {
      setCaptureSystemAudio(true);
    }
  };

  const initiateRecordingSequence = () => {
    if (captureSystemAudio) {
      setShowAudioGuide(true);
    } else {
      startRecording();
    }
  };

  const startRecording = async () => {
    setShowAudioGuide(false);
    setState(prev => ({ ...prev, error: null }));
    const streams: MediaStream[] = [];
    
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      audioContextRef.current = ctx;
      const dest = ctx.createMediaStreamDestination();

      // 1. Get Microphone Audio
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streams.push(micStream);
        const micSource = ctx.createMediaStreamSource(micStream);
        micSource.connect(dest);
      } catch (err) {
        throw new Error("Microphone access denied. Please allow microphone access.");
      }

      // 2. Get System Audio (if requested)
      if (captureSystemAudio) {
        try {
          const sysStream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              displaySurface: ['browser', 'window', 'monitor'],
            },
            audio: true
          });
          
          // Check if audio track exists (User checked "Share Audio")
          const audioTrack = sysStream.getAudioTracks()[0];
          if (!audioTrack) {
            // If no audio, stop the video track immediately and warn
            sysStream.getTracks().forEach(t => t.stop());
            throw new Error("System audio not detected. Please ensure you check the 'Share audio' box in the selection window.");
          }

          setVideoStream(sysStream);
          streams.push(sysStream);
          const sysSource = ctx.createMediaStreamSource(sysStream);
          sysSource.connect(dest);

          // If user stops sharing screen via browser UI, stop recording
          audioTrack.onended = () => {
            stopRecording();
          };

        } catch (err: any) {
          // If user cancels or error
          cleanupAudioResources(); // Clean up mic
          if (err.message.includes("System audio")) throw err;
          throw new Error("Meeting selection cancelled.");
        }
      }

      inputStreamsRef.current = streams;
      const mixedStream = dest.stream;
      setStream(mixedStream);

      const mediaRecorder = new MediaRecorder(mixedStream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        // Use standard webm for browser recording
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        handleProcessAudio(audioBlob);
        cleanupAudioResources();
      };

      mediaRecorder.start();
      setState(prev => ({ ...prev, isRecording: true, error: null, duration: 0 }));

      // Start Timer
      timerRef.current = window.setInterval(() => {
        setState(prev => ({ ...prev, duration: prev.duration + 1 }));
      }, 1000);

    } catch (err: any) {
      console.error(err);
      cleanupAudioResources();
      setState(prev => ({ ...prev, error: err.message || "Could not start recording." }));
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setState(prev => ({ ...prev, isRecording: false }));
    }
  };

  const handleProcessAudio = async (audioBlob: Blob) => {
    setState(prev => ({ ...prev, isProcessing: true }));
    setNotes(""); 

    try {
      await generateMeetingNotes(audioBlob, activeTemplate, (chunk) => {
        setNotes(prev => prev + chunk);
        if (notesEndRef.current) {
          notesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
      });
    } catch (error) {
      setState(prev => ({ ...prev, error: "Failed to process audio. Please try again." }));
    } finally {
      setState(prev => ({ ...prev, isProcessing: false }));
    }
  };

  const reset = () => {
    setNotes("");
    setMeetingLink("");
    setCaptureSystemAudio(false);
    cleanupAudioResources();
    setState({
      isRecording: false,
      isProcessing: false,
      error: null,
      duration: 0
    });
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(notes);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Safe cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAudioResources();
    };
  }, []);

  // Video preview effect
  useEffect(() => {
    if (videoRef.current && videoStream) {
      videoRef.current.srcObject = videoStream;
    }
  }, [videoStream]);

  // PWA Install Prompt Logic
  useEffect(() => {
    const handler = (e: any) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later.
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    // Show the install prompt
    deferredPrompt.prompt();
    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;
    // We've used the prompt, and can't use it again, throw it away
    setDeferredPrompt(null);
  };

  const handleShareClick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Scribe AI',
          text: 'Check out this AI meeting assistant prototype!',
          url: window.location.href,
        });
      } catch (err) {
        // User cancelled or not supported
      }
    } else {
       // Fallback to copy link
       navigator.clipboard.writeText(window.location.href);
       setCopied(true);
       setTimeout(() => setCopied(false), 2000);
       // Optional: Show a toast here
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 font-sans">
      {/* Sidebar */}
      <div className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200 p-6">
        <div className="flex items-center space-x-2 mb-8 text-indigo-600">
          <Sparkles size={24} strokeWidth={2.5} />
          <span className="text-xl font-bold tracking-tight text-slate-900">Scribe</span>
        </div>
        
        <nav className="space-y-1">
          <button className="w-full flex items-center space-x-3 px-3 py-2 bg-indigo-50 text-indigo-700 rounded-lg font-medium text-sm">
            <Mic size={18} />
            <span>New Recording</span>
          </button>
          <button className="w-full flex items-center space-x-3 px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg font-medium text-sm transition-colors">
            <FileText size={18} />
            <span>Past Meetings</span>
          </button>
        </nav>

        <div className="mt-auto space-y-4">
          <div className="space-y-2">
            {deferredPrompt && (
              <button 
                onClick={handleInstallClick}
                className="w-full flex items-center space-x-3 px-3 py-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg font-medium text-sm transition-colors"
              >
                <Download size={18} />
                <span>Install App</span>
              </button>
            )}
            <button 
              onClick={handleShareClick}
              className="w-full flex items-center space-x-3 px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium text-sm transition-colors"
            >
              <Share2 size={18} />
              <span>Share Prototype</span>
            </button>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Current Plan</p>
            <p className="text-sm font-medium text-slate-900">Pro Member</p>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 mb-1">
              <div className="bg-indigo-500 h-1.5 rounded-full w-2/3"></div>
            </div>
            <p className="text-xs text-slate-400">12/20 hours used</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-slate-200 bg-white/50 backdrop-blur-sm z-10 sticky top-0">
          <h1 className="text-lg font-semibold text-slate-800">
            {state.isRecording ? 'Recording in progress...' : 'New Session'}
          </h1>
          <div className="flex items-center space-x-4">
            {state.duration > 0 && (
              <div className="flex items-center space-x-2 px-3 py-1 bg-slate-100 rounded-full text-slate-600 font-mono text-sm">
                <Clock size={14} />
                <span>{formatTime(state.duration)}</span>
              </div>
            )}
            {/* Mobile Share/Install (visible only on small screens) */}
            <button onClick={handleShareClick} className="md:hidden p-2 text-slate-600">
              <Share2 size={20} />
            </button>
          </div>
        </header>

        {/* Scrollable Area */}
        <main className="flex-1 overflow-y-auto p-8 scroll-smooth pb-40">
          <div className="max-w-5xl mx-auto">
            
            {/* Template Selection Phase */}
            {!state.isRecording && !state.isProcessing && notes.length === 0 && (
              <div className="animate-fade-in-up">
                <div className="mb-6">
                  <h2 className="text-3xl font-bold text-slate-900 mb-2">What kind of meeting is this?</h2>
                  <p className="text-slate-500">Choose a template to help Gemini structure your notes effectively.</p>
                </div>

                {/* Meeting Link Input */}
                <div className="relative mb-8 group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={20} />
                  </div>
                  <input
                    type="text"
                    placeholder="Paste Zoom, Google Meet, or Teams link (optional)"
                    value={meetingLink}
                    onChange={handleLinkChange}
                    className="w-full pl-11 pr-4 py-3.5 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all shadow-sm"
                  />
                  {meetingLink && (
                     <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                        <span className="text-xs font-medium bg-indigo-50 text-indigo-600 px-2 py-1 rounded-md">
                          Auto-capture enabled
                        </span>
                     </div>
                  )}
                </div>
                
                <TemplateSelector 
                  selectedTemplate={activeTemplate} 
                  onSelect={setActiveTemplate} 
                />

                {/* Floating Action Bar (Controls) */}
                <div className="fixed bottom-10 left-0 right-0 z-20 pointer-events-none flex flex-col items-center space-y-4">
                   <div className="pointer-events-auto flex flex-col items-center space-y-4">
                      {/* Audio Source Toggle */}
                      <div 
                        className="bg-white/90 backdrop-blur border border-slate-200 p-2 rounded-full shadow-lg flex items-center space-x-3 cursor-pointer hover:bg-white transition-all transform hover:scale-[1.02]"
                        onClick={() => setCaptureSystemAudio(!captureSystemAudio)}
                      >
                        <div className={`p-2 rounded-full transition-colors ${captureSystemAudio ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                          <Monitor size={18} />
                        </div>
                        <div className="pr-2 text-left">
                          <p className={`text-sm font-medium ${captureSystemAudio ? 'text-indigo-900' : 'text-slate-600'}`}>
                            Capture Meeting Audio
                          </p>
                          <p className="text-[10px] text-slate-400 font-medium">
                            {captureSystemAudio ? 'Enabled' : 'Off (Mic only)'}
                          </p>
                        </div>
                        <div className={`w-10 h-6 rounded-full p-1 transition-colors ${captureSystemAudio ? 'bg-indigo-500' : 'bg-slate-300'}`}>
                          <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${captureSystemAudio ? 'translate-x-4' : 'translate-x-0'}`} />
                        </div>
                      </div>

                      {/* Start Button */}
                      <button
                        onClick={initiateRecordingSequence}
                        className="flex items-center space-x-3 bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-4 rounded-full shadow-xl hover:shadow-indigo-500/30 transition-all transform hover:scale-105 active:scale-95"
                      >
                        {meetingLink ? <ExternalLink size={24} /> : <Mic size={24} />}
                        <span className="text-lg font-medium">
                          {meetingLink ? "Join & Record" : "Start Recording"}
                        </span>
                      </button>
                   </div>
                </div>
              </div>
            )}

            {/* Recording Phase */}
            {state.isRecording && (
              <div className="flex flex-col items-center justify-center min-h-[400px] space-y-8 animate-fade-in">
                
                {/* Visualizer and Video Preview Container */}
                <div className="relative w-full max-w-2xl mx-auto">
                   
                   {/* Background Pulse */}
                   <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-indigo-100 rounded-full animate-pulse -z-10"></div>

                   {/* Video Preview if System Audio is active */}
                   {captureSystemAudio && videoStream && (
                     <div className="mb-8 rounded-xl overflow-hidden shadow-lg border border-slate-200 bg-slate-900 relative aspect-video group">
                        <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-contain opacity-80 group-hover:opacity-100 transition-opacity" />
                        <div className="absolute top-3 left-3 bg-black/60 backdrop-blur text-white text-xs px-2 py-1 rounded flex items-center space-x-1">
                          <Monitor size={12} />
                          <span>Capturing Audio from this window</span>
                        </div>
                     </div>
                   )}

                   {/* Mic Icon if no video */}
                   {!captureSystemAudio && (
                      <div className="flex justify-center mb-8">
                        <div className="relative p-8 bg-white rounded-full shadow-xl border-4 border-indigo-50">
                          <Mic size={48} className="text-indigo-600" />
                        </div>
                      </div>
                   )}

                  <div className="text-center space-y-2 mb-8">
                    <h3 className="text-2xl font-bold text-slate-900">Listening...</h3>
                    <p className="text-slate-500">
                      {meetingLink ? 'Recording meeting from link' : `Using ${activeTemplate.label} template`}
                    </p>
                  </div>

                  <div className="w-full bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <AudioVisualizer stream={stream} isRecording={state.isRecording} />
                  </div>
                </div>

                <button
                  onClick={stopRecording}
                  className="mt-4 flex items-center space-x-2 bg-rose-500 hover:bg-rose-600 text-white px-6 py-3 rounded-full font-medium shadow-md transition-colors hover:shadow-lg"
                >
                  <Square size={18} fill="currentColor" />
                  <span>Stop & Process</span>
                </button>
              </div>
            )}

            {/* Processing/Result Phase */}
            {(state.isProcessing || notes.length > 0) && (
              <div className="flex flex-col h-full animate-fade-in">
                
                {state.isProcessing && notes.length === 0 && (
                   <div className="flex flex-col items-center justify-center py-20 space-y-4">
                      <Sparkles className="animate-spin text-indigo-500" size={32} />
                      <p className="text-slate-500 font-medium">Gemini is thinking...</p>
                   </div>
                )}

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[500px]">
                  <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                        <FileText size={18} />
                      </div>
                      <div>
                         <h3 className="font-semibold text-slate-900">{activeTemplate.label} Notes</h3>
                         <p className="text-xs text-slate-500">{new Date().toLocaleDateString()} • {formatTime(state.duration)}</p>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                       <button 
                        onClick={copyToClipboard}
                        className="p-2 hover:bg-white rounded-lg text-slate-500 hover:text-indigo-600 transition-colors"
                        title="Copy to clipboard"
                       >
                         {copied ? <Check size={18} className="text-green-500" /> : <Copy size={18} />}
                       </button>
                    </div>
                  </div>
                  
                  <div className="p-8 font-serif leading-relaxed text-slate-800 text-lg whitespace-pre-wrap">
                    {notes}
                    <div ref={notesEndRef} />
                  </div>
                </div>

                {!state.isProcessing && (
                  <div className="flex justify-center mt-8 pb-8">
                     <button 
                      onClick={reset}
                      className="flex items-center space-x-2 text-slate-500 hover:text-slate-800 px-6 py-3 bg-white border border-slate-200 rounded-full shadow-sm hover:shadow-md transition-all"
                     >
                        <RotateCcw size={18} />
                        <span>Start New Session</span>
                     </button>
                  </div>
                )}
              </div>
            )}

            {state.error && (
               <div className="mt-4 p-4 bg-red-50 text-red-600 rounded-lg border border-red-200 flex items-center justify-between">
                 <div className="flex items-center space-x-2">
                    <AlertCircle size={20} />
                    <span>{state.error}</span>
                 </div>
                 <button onClick={() => setState(s => ({...s, error: null}))} className="font-bold hover:underline">Dismiss</button>
               </div>
            )}
          </div>
        </main>

        {/* System Audio Guide Modal */}
        {showAudioGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden scale-100 animate-scale-in">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <MonitorUp className="text-indigo-600" />
                  Connect Meeting Audio
                </h3>
                <button onClick={() => setShowAudioGuide(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 space-y-6">
                {meetingLink ? (
                   // Link-based Flow
                   <div className="space-y-4">
                     <p className="text-slate-600">
                       We'll open your meeting in a new tab. Please follow these two steps:
                     </p>
                     
                     <div className="flex items-center gap-4 p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                       <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-200 flex items-center justify-center text-indigo-700 font-bold">1</div>
                       <div className="flex-1">
                         <p className="font-semibold text-slate-900">Launch Meeting</p>
                         <p className="text-sm text-slate-600">Open the link in a new tab</p>
                       </div>
                       <button 
                         onClick={() => window.open(meetingLink, '_blank')}
                         className="px-4 py-2 bg-white text-indigo-600 text-sm font-semibold rounded-lg shadow-sm hover:bg-indigo-50 border border-indigo-200 transition-colors"
                       >
                         Open Link
                       </button>
                     </div>

                     <div className="flex items-center gap-4 p-4 bg-amber-50 rounded-xl border border-amber-100">
                       <div className="flex-shrink-0 w-8 h-8 rounded-full bg-amber-200 flex items-center justify-center text-amber-800 font-bold">2</div>
                       <div className="flex-1">
                         <p className="font-semibold text-slate-900">Select That Tab</p>
                         <p className="text-sm text-slate-600">In the next popup, select the tab you just opened.</p>
                       </div>
                     </div>
                   </div>
                ) : (
                  // Manual Flow
                  <>
                    <p className="text-slate-600">
                      To record the meeting, we need you to show us where it's happening.
                    </p>
                    <div className="space-y-4">
                      <div className="flex items-start gap-4 p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                        <div className="w-8 h-8 rounded-full bg-indigo-200 flex items-center justify-center flex-shrink-0 text-indigo-700 font-bold">1</div>
                        <div>
                          <p className="font-semibold text-slate-900">Select the Window</p>
                          <p className="text-sm text-slate-600">Choose the specific tab or window where your Zoom/Meet call is.</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4 p-4 bg-amber-50 rounded-xl border border-amber-100">
                        <div className="w-8 h-8 rounded-full bg-amber-200 flex items-center justify-center flex-shrink-0 text-amber-800 font-bold">2</div>
                        <div>
                          <p className="font-semibold text-slate-900">Enable Audio Sharing</p>
                          <p className="text-sm text-slate-600">Check the <span className="font-bold">"Share tab audio"</span> or <span className="font-bold">"Share audio"</span> box in the popup.</p>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="p-6 bg-slate-50 flex justify-end space-x-3">
                <button 
                  onClick={() => setShowAudioGuide(false)}
                  className="px-5 py-2.5 text-slate-600 font-medium hover:bg-white rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={startRecording}
                  className="px-6 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 shadow-lg shadow-indigo-200 flex items-center gap-2 transition-all transform hover:scale-[1.02]"
                >
                  {meetingLink ? "Select Meeting Tab" : "Select Meeting Window"}
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default App;