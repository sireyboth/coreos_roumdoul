<?php

namespace App\Filament\Resources;

use App\Filament\Concerns\RequiresPlatformPermission;
use App\Filament\Resources\InvoiceTemplateResource\Pages;
use App\Models\InvoiceTemplate;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

/**
 * Which invoice designs companies can choose, under what name and in what order.
 * New designs and versions come with the code, so none are added or deleted here.
 */
class InvoiceTemplateResource extends Resource
{
    use RequiresPlatformPermission;

    protected static string $permissionArea = 'invoice_templates';

    protected static ?string $model = InvoiceTemplate::class;

    protected static ?string $navigationIcon = 'heroicon-o-document-text';

    protected static ?string $navigationGroup = 'Platform';

    public static function canCreate(): bool
    {
        return false;
    }

    public static function form(Form $form): Form
    {
        return $form->schema([
            Forms\Components\TextInput::make('name_en')->label('Name (English)')->required()->maxLength(80),
            Forms\Components\TextInput::make('name_km')->label('Name (Khmer)')->required()->maxLength(80),
            Forms\Components\TextInput::make('sort_order')->numeric()->minValue(0)->maxValue(999)->required(),
            Forms\Components\Toggle::make('is_active')->label('Companies can choose it')
                ->helperText('Turning it off never changes invoices already issued with it.'),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('sort_order')
            ->columns([
                Tables\Columns\TextColumn::make('name_en')->label('Name'),
                Tables\Columns\TextColumn::make('name_km')->label('Khmer name'),
                Tables\Columns\TextColumn::make('code'),
                Tables\Columns\TextColumn::make('version'),
                Tables\Columns\TextColumn::make('sort_order'),
                Tables\Columns\IconColumn::make('is_active')->label('Offered')->boolean(),
            ])
            ->actions([Tables\Actions\EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ManageInvoiceTemplates::route('/')];
    }
}
