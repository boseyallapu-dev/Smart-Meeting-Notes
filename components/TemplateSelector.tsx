import React from 'react';
import { TEMPLATES } from '../constants';
import { Template } from '../types';
import * as Icons from 'lucide-react';

interface TemplateSelectorProps {
  selectedTemplate: Template;
  onSelect: (t: Template) => void;
  disabled?: boolean;
}

export const TemplateSelector: React.FC<TemplateSelectorProps> = ({ 
  selectedTemplate, 
  onSelect,
  disabled 
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
      {TEMPLATES.map((template) => {
        // Dynamic Icon Component
        const IconComponent = (Icons as any)[template.icon] || Icons.HelpCircle;
        const isSelected = selectedTemplate.id === template.id;

        return (
          <button
            key={template.id}
            onClick={() => onSelect(template)}
            disabled={disabled}
            className={`
              relative p-4 rounded-xl border-2 text-left transition-all duration-200 group
              ${isSelected 
                ? 'border-indigo-600 bg-indigo-50/50 shadow-sm' 
                : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            <div className="flex items-start space-x-3">
              <div className={`
                p-2 rounded-lg 
                ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:text-slate-700'}
              `}>
                <IconComponent size={20} />
              </div>
              <div>
                <h3 className={`font-semibold ${isSelected ? 'text-indigo-900' : 'text-slate-900'}`}>
                  {template.label}
                </h3>
                <p className="text-sm text-slate-500 mt-1 leading-snug">
                  {template.description}
                </p>
              </div>
            </div>
            
            {isSelected && (
              <div className="absolute top-3 right-3">
                <span className="flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500"></span>
                </span>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
};