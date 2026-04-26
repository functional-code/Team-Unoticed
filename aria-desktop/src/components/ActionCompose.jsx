import React, { useState } from 'react';
import { Button, Textarea, Spinner } from '@heroui/react';
import { motion, AnimatePresence } from 'framer-motion';

const ActionCompose = () => {
  const [text, setText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedResult, setParsedResult] = useState(null);
  const [error, setError] = useState(null);

  const handleParse = async () => {
    if (!text.trim()) return;
    setIsParsing(true);
    setError(null);
    try {
      // Try parsing as event first, then note
      const res = await window.aria.api.post('/api/compose/parse_event', { text });
      if (res && res.title) {
        setParsedResult({ type: 'event', ...res });
      } else {
        const noteRes = await window.aria.api.post('/api/compose/parse_note', { text });
        setParsedResult({ type: 'note', ...noteRes });
      }
    } catch (err) {
      console.error('Parsing failed:', err);
      setError('Failed to understand. Try being more specific.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!parsedResult) return;
    try {
      if (parsedResult.type === 'event') {
        await window.aria.api.post('/api/actions/create_event', {
          account_id: 'primary', // Placeholder
          ...parsedResult
        });
      } else {
        await window.aria.api.post('/api/actions/add_note', {
          content: parsedResult.content || text
        });
      }
      // Reset
      setText('');
      setParsedResult(null);
    } catch (err) {
      setError('Action failed. Check connections.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Textarea
          placeholder="Schedule a meeting with... or Note: ..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          variant="flat"
          className="bg-[#161616] border-[#222222] text-[#EBEBEB] text-sm"
          minRows={3}
          maxRows={6}
          classNames={{
            input: "placeholder:text-[#3D3D3D] text-[13px]",
            inputWrapper: "bg-[#161616] border border-[#222222] hover:bg-[#161616] group-data-[focus=true]:bg-[#161616] group-data-[focus=true]:border-[#3D6FCC]"
          }}
        />
        <div className="absolute bottom-2 right-2 flex items-center gap-2">
          {text.length > 0 && !parsedResult && (
            <Button
              size="sm"
              onPress={handleParse}
              isLoading={isParsing}
              className="h-7 px-3 bg-[#3D6FCC] text-[#EBEBEB] text-[11px] font-semibold rounded-md min-w-0"
            >
              Parse
            </Button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {parsedResult && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            className="p-3 bg-[#161616] border border-[#3D6FCC]/30 rounded-lg flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-widest font-bold text-[#3D6FCC]">
                Detected {parsedResult.type}
              </span>
              <button 
                onClick={() => setParsedResult(null)}
                className="text-[#7A7A7A] hover:text-[#EBEBEB]"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="text-[12px] text-[#EBEBEB]">
              {parsedResult.type === 'event' ? (
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">{parsedResult.title}</p>
                  <p className="text-[#7A7A7A]">{parsedResult.start_iso}</p>
                </div>
              ) : (
                <p>{parsedResult.content || text}</p>
              )}
            </div>

            <Button
              size="sm"
              onPress={handleConfirm}
              className="h-8 w-full bg-[#3D6FCC] text-[#EBEBEB] text-[11px] font-bold rounded-md"
            >
              Confirm Action
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p className="text-[10px] text-[#A63228] px-1 font-medium">{error}</p>
      )}
    </div>
  );
};

export default ActionCompose;