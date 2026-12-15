import { Schema, model, Document, Types } from 'mongoose';

export interface IOptionChoice {
  name: string;
  price: number;
  isActive: boolean;
}

export interface IOptionGroup {
  name: string;
  required: boolean;
  multiSelect: boolean;
  minSelectable?: number;
  maxSelectable?: number;
  choices: IOptionChoice[];
}

export interface IMenuItem extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  price: number;
  image: string;
  storeId: Types.ObjectId;
  category: string;
  isAvailable: boolean;
  options: IOptionGroup[];
  createdAt: Date;
  updatedAt: Date;
}

const OptionChoiceSchema = new Schema<IOptionChoice>(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const OptionGroupSchema = new Schema<IOptionGroup>(
  {
    name: { type: String, required: true, trim: true },
    required: { type: Boolean, default: false },
    multiSelect: { type: Boolean, default: false },
    minSelectable: { type: Number, min: 0, validate: Number.isInteger },
    maxSelectable: { type: Number, min: 0, validate: Number.isInteger },
    choices: { type: [OptionChoiceSchema], default: [] },
  },
  { _id: false }
);

const MenuItemSchema = new Schema<IMenuItem>(
  {
    name: { type: String, required: true, trim: true, index: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, default: '' },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    category: { type: String, default: 'general', index: true },
    isAvailable: { type: Boolean, default: true },
    options: { type: [OptionGroupSchema], default: [] },
  },
  { timestamps: true }
);

MenuItemSchema.index({ storeId: 1, category: 1 });

export const MenuItem = model<IMenuItem>('MenuItem', MenuItemSchema);